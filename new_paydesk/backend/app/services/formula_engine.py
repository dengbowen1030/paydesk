"""Bounded, immutable formula AST shared by previews and persisted payroll.

Arithmetic is Decimal at 80 significant digits (recurring divisions are rounded
at that precision). LEGACY_JS_ROUND reproduces binary64 conversion, EPSILON,
Math.round and division at each rounding operation. It deliberately does not
turn Decimal arithmetic into the old JavaScript floating-point interpreter;
historical amounts already frozen by that interpreter remain authoritative.
M5's evaluate_legacy_formula reuses this AST with complete binary64 arithmetic
when reproducing a newly imported old backup; the M4 entry points are unchanged.
"""
from __future__ import annotations

from dataclasses import dataclass
from decimal import Context, Decimal, DecimalException, ROUND_HALF_EVEN, ROUND_HALF_UP, localcontext
from fractions import Fraction
from functools import lru_cache
import re
from types import MappingProxyType

from app.core.errors import AppError


MAX_SAFE_CENTS = 9007199254740991
MAX_EXPRESSION_LENGTH = 1000
MAX_TOKENS = 512
MAX_NODES = 256
MAX_DEPTH = 32
MAX_ROUND_PLACES = 8
_MAX_MONEY_YUAN = Decimal("90071992547409.91")
_CONTEXT = Context(prec=80, rounding=ROUND_HALF_UP, Emin=-1000, Emax=1000)
_ZERO = Decimal(0)
_ONE = Decimal(1)
_EPSILON = Fraction(1, 1 << 52)

VARIABLE_ALIASES = MappingProxyType({
    "commute": ("a", "上下班"),
    "refund": ("b", "退款"),
    "transfer": ("c", "转账"),
    "commission": ("d", "佣金", "顾客用存款"),
    "deposit": ("e", "存款", "顾客存款"),
    "cost": ("f", "成本"),
    "afterSales": ("g", "售后"),
    "rate": ("r", "提成比例", "提成"),
    "adSpend": ("t", "投流", "投流费"),
})
VAR_ALIASES = MappingProxyType({
    alias: key for key, aliases in VARIABLE_ALIASES.items() for alias in (key, *aliases)
})
SUPPORTED_FUNCTIONS = ("ROUND", "MIN", "MAX", "ABS", "IF")
_NUMBER = re.compile(r"(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)")
_IDENTIFIER = re.compile(r"[A-Za-z_\u4e00-\u9fff][A-Za-z0-9_\u4e00-\u9fff]*")
_COMPARISONS = frozenset({">", "<", ">=", "<=", "==", "!="})


@dataclass(frozen=True, slots=True)
class FormulaResult:
    normalized_variables: dict[str, str]
    unrounded_yuan: str
    amount_cents: int


@dataclass(frozen=True, slots=True)
class _Token:
    kind: str
    value: str
    position: int


@dataclass(frozen=True, slots=True)
class _Node:
    kind: str
    value: str | Decimal
    children: tuple[_Node, ...]
    position: int
    depth: int


@dataclass(frozen=True, slots=True)
class CompiledFormula:
    source: str
    root: _Node


def _invalid(position: int, message: str) -> AppError:
    return AppError("FORMULA_INVALID", 422, f"公式位置 {position + 1}：{message}")


def _bounded(value: Decimal, position: int) -> Decimal:
    if not value.is_finite():
        raise _invalid(position, "数值必须为有限 Decimal")
    parts = value.as_tuple()
    if len(parts.digits) > 80 or abs(parts.exponent) > 110:
        raise _invalid(position, "数值精度或指数超出允许范围")
    if value and not -30 <= value.adjusted() <= 30:
        raise _invalid(position, "数值规模超出允许范围")
    return value


def _tokenize(source: str) -> tuple[_Token, ...]:
    tokens = []
    position = 0
    while position < len(source):
        character = source[position]
        if character.isspace():
            position += 1
            continue
        number = _NUMBER.match(source, position)
        identifier = _IDENTIFIER.match(source, position) if number is None else None
        if number:
            text = number.group()
            if sum(character != "." for character in text) > 40:
                raise _invalid(position, "数字字面量最多 40 位")
            token = _Token("number", text, position)
            position = number.end()
        elif identifier:
            token = _Token("identifier", identifier.group(), position)
            position = identifier.end()
        else:
            pair = source[position:position + 2]
            if pair in {">=", "<=", "==", "!="}:
                token = _Token("operator", pair, position)
                position += 2
            elif character in "+-*/><":
                token = _Token("operator", character, position)
                position += 1
            elif character in "(),":
                token = _Token(character, character, position)
                position += 1
            else:
                raise _invalid(position, "无法识别的字符")
        tokens.append(token)
        if len(tokens) > MAX_TOKENS:
            raise _invalid(token.position, "公式符号过多")
    tokens.append(_Token("end", "", len(source)))
    return tuple(tokens)


class _Parser:
    def __init__(self, source: str):
        self.tokens = _tokenize(source)
        self.index = 0
        self.node_count = 0

    @property
    def current(self) -> _Token:
        return self.tokens[self.index]

    def take(self) -> _Token:
        token = self.current
        self.index += 1
        return token

    def node(self, kind: str, value: str | Decimal, token: _Token, *children: _Node) -> _Node:
        self.node_count += 1
        depth = 1 + max((child.depth for child in children), default=0)
        if self.node_count > MAX_NODES:
            raise _invalid(token.position, "公式节点过多")
        if depth > MAX_DEPTH:
            raise _invalid(token.position, "公式计算层级过深")
        return _Node(kind, value, children, token.position, depth)

    def parse(self) -> _Node:
        result = self.expression(0)
        if self.current.kind != "end":
            raise _invalid(self.current.position, "公式末尾有多余内容")
        return result

    def expression(self, nesting: int) -> _Node:
        if nesting > MAX_DEPTH:
            raise _invalid(self.current.position, "公式嵌套过深")
        left = self.addition(nesting)
        while self.current.value in _COMPARISONS:
            token = self.take()
            left = self.node("binary", token.value, token, left, self.addition(nesting))
        return left

    def addition(self, nesting: int) -> _Node:
        left = self.product(nesting)
        while self.current.kind == "operator" and self.current.value in {"+", "-"}:
            token = self.take()
            left = self.node("binary", token.value, token, left, self.product(nesting))
        return left

    def product(self, nesting: int) -> _Node:
        left = self.unary(nesting)
        while self.current.kind == "operator" and self.current.value in {"*", "/"}:
            token = self.take()
            left = self.node("binary", token.value, token, left, self.unary(nesting))
        return left

    def unary(self, nesting: int) -> _Node:
        prefixes = []
        while self.current.kind == "operator" and self.current.value in {"+", "-"}:
            prefixes.append(self.take())
            if len(prefixes) > MAX_DEPTH:
                raise _invalid(prefixes[-1].position, "一元运算嵌套过深")
        node = self.primary(nesting)
        for prefix in reversed(prefixes):
            node = self.node("unary", prefix.value, prefix, node)
        return node

    def primary(self, nesting: int) -> _Node:
        token = self.current
        if token.kind == "number":
            self.take()
            return self.node("number", _bounded(Decimal(token.value), token.position), token)
        if token.kind == "(":
            self.take()
            result = self.expression(nesting + 1)
            self.close_parenthesis()
            return result
        if token.kind != "identifier":
            raise _invalid(token.position, "应为数字、变量、函数或括号表达式")
        self.take()
        if self.current.kind != "(":
            canonical = VAR_ALIASES.get(token.value)
            if canonical is None:
                raise _invalid(token.position, "未知变量")
            return self.node("variable", canonical, token)
        name = token.value.upper()
        if name not in SUPPORTED_FUNCTIONS:
            raise _invalid(token.position, "未知函数")
        self.take()
        arguments = []
        if self.current.kind != ")":
            arguments.append(self.expression(nesting + 1))
            while self.current.kind == ",":
                self.take()
                arguments.append(self.expression(nesting + 1))
        self.close_parenthesis()
        count = len(arguments)
        if ((name == "ROUND" and count not in (1, 2))
                or (name == "ABS" and count != 1)
                or (name == "IF" and count != 3)
                or (name in {"MIN", "MAX"} and count < 1)):
            raise _invalid(token.position, "函数参数数量不正确")
        return self.node("call", name, token, *arguments)

    def close_parenthesis(self) -> None:
        if self.current.kind != ")":
            raise _invalid(self.current.position, "缺少右括号")
        self.take()


@lru_cache(maxsize=128)
def _compile_cached(source: str) -> CompiledFormula:
    root = _Parser(source).parse()
    with localcontext(_CONTEXT):
        _validate_constant_round_places(root)
    return CompiledFormula(source, root)


def compile_formula(expr: str) -> CompiledFormula:
    """Validate syntax/resources and return a reusable frozen AST (bounded cache)."""
    if not isinstance(expr, str):
        raise _invalid(0, "公式不能为空且必须为字符串")
    if len(expr) > MAX_EXPRESSION_LENGTH:
        raise _invalid(MAX_EXPRESSION_LENGTH, "公式最多 1000 个字符")
    if not expr.strip():
        raise _invalid(0, "公式不能为空且必须为字符串")
    return _compile_cached(expr)


def _decimal_text(value: Decimal) -> str:
    if not value:
        return "0"
    text = format(value, "f")
    return text.rstrip("0").rstrip(".") if "." in text else text


def _prepare_variables(variables: dict[str, Decimal]) -> dict[str, Decimal]:
    if not isinstance(variables, dict):
        raise _invalid(0, "变量必须为规范键到 Decimal 的映射")
    prepared = {key: (Decimal("0.7") if key == "rate" else _ZERO) for key in VARIABLE_ALIASES}
    for key, value in variables.items():
        if key not in prepared:
            raise _invalid(0, "输入包含未知变量键")
        if not isinstance(value, Decimal):
            raise _invalid(0, f"变量 {key} 必须为 Decimal，不能传入浮点数")
        _bounded(value, 0)
        if key == "rate":
            if not _ZERO <= value <= _ONE:
                raise _invalid(0, "变量 rate 必须在 0 到 1 之间")
        elif value.copy_abs() > _MAX_MONEY_YUAN:
            raise _invalid(0, f"变量 {key} 超出安全整数分范围")
        prepared[key] = value
    return prepared


def _binary64(value: Fraction) -> Fraction:
    """Nearest-even binary64 using bounded integers, without converting to float.

    Engine magnitudes are bounded far inside the normal binary64 exponent range.
    """
    if not value:
        return Fraction(0)
    sign = -1 if value < 0 else 1
    numerator, denominator = abs(value.numerator), value.denominator
    exponent = numerator.bit_length() - denominator.bit_length()
    if ((exponent >= 0 and numerator < denominator << exponent)
            or (exponent < 0 and numerator << -exponent < denominator)):
        exponent -= 1
    shift = 52 - exponent
    scaled_numerator = numerator << shift if shift >= 0 else numerator
    scaled_denominator = denominator if shift >= 0 else denominator << -shift
    significand, remainder = divmod(scaled_numerator, scaled_denominator)
    if 2 * remainder > scaled_denominator or (2 * remainder == scaled_denominator and significand % 2):
        significand += 1
    if shift >= 0:
        return Fraction(sign * significand, 1 << shift)
    return Fraction(sign * (significand << -shift))


def _shortest_decimal(value: Fraction) -> Decimal:
    """Return a compact decimal which maps back to this exact binary64 value."""
    if not value:
        return _ZERO
    # Seventeen significant digits always distinguish a normal binary64 value.
    for precision in range(1, 18):
        with localcontext(_CONTEXT) as context:
            context.prec = precision
            context.rounding = ROUND_HALF_EVEN
            candidate = Decimal(value.numerator) / Decimal(value.denominator)
        if _binary64(Fraction(candidate)) == value:
            return candidate
    raise _invalid(0, "历史舍入结果无法安全表示")


def _round(value: Decimal, places: int, mode: str) -> Decimal:
    if mode == "ROUND_HALF_UP":
        return value.quantize(_ONE.scaleb(-places), rounding=ROUND_HALF_UP)
    # Preserve every binary64 boundary in the original JS formula.js/utils.js:
    # p = Math.pow(10,n); Math.round((x + Number.EPSILON) * p) / p.
    power = _binary64(Fraction(10) ** places)
    adjusted = _binary64(_binary64(Fraction(value)) + _EPSILON)
    scaled = _binary64(adjusted * power)
    integer = (2 * scaled.numerator + scaled.denominator) // (2 * scaled.denominator)
    return _shortest_decimal(_binary64(Fraction(integer) / power))


def _round_places(value: Decimal, position: int) -> int:
    if value != value.to_integral_value() or not -MAX_ROUND_PLACES <= value <= MAX_ROUND_PLACES:
        raise _invalid(position, "ROUND 精度必须为 -8 到 8 之间的整数")
    return int(value)


def _validate_constant_round_places(node: _Node) -> bool:
    """Reject unconditionally invalid constant precision before saving a formula."""
    constant_children = tuple(_validate_constant_round_places(child) for child in node.children)
    if node.kind == "call" and node.value == "ROUND" and len(node.children) == 2 and constant_children[1]:
        precision = node.children[1]
        # A nested ROUND may produce different valid precision in the two modes.
        for mode in ("ROUND_HALF_UP", "LEGACY_JS_ROUND"):
            try:
                _round_places(_evaluate(precision, {}, mode), precision.position)
                break
            except AppError:
                if mode == "LEGACY_JS_ROUND":
                    raise
    return node.kind != "variable" and all(constant_children)


def _evaluate(node: _Node, variables: dict[str, Decimal], mode: str) -> Decimal:
    if node.kind == "number":
        return node.value
    if node.kind == "variable":
        return variables[node.value]
    try:
        values = tuple(_evaluate(child, variables, mode) for child in node.children)
        if node.kind == "unary":
            result = -values[0] if node.value == "-" else values[0]
        elif node.kind == "binary":
            left, right = values
            if node.value == "+":
                result = left + right
            elif node.value == "-":
                result = left - right
            elif node.value == "*":
                result = left * right
            elif node.value == "/":
                result = _ZERO if not right else left / right
            else:
                comparisons = {">": left > right, "<": left < right, ">=": left >= right,
                               "<=": left <= right, "==": left == right, "!=": left != right}
                result = _ONE if comparisons[node.value] else _ZERO
        elif node.value == "ABS":
            result = values[0].copy_abs()
        elif node.value == "MIN":
            result = min(values)
        elif node.value == "MAX":
            result = max(values)
        elif node.value == "IF":
            # As in the old engine, all arguments are checked before selecting.
            result = values[1] if values[0] else values[2]
        else:
            precision = values[1] if len(values) == 2 else _ZERO
            position = node.children[1].position if len(values) == 2 else node.position
            result = _round(values[0], _round_places(precision, position), mode)
        return _bounded(result, node.position)
    except DecimalException as error:
        raise _invalid(node.position, "Decimal 运算超出安全范围") from error


def evaluate_compiled(
    formula: CompiledFormula,
    variables: dict[str, Decimal],
    rounding_mode: str = "ROUND_HALF_UP",
) -> FormulaResult:
    """Evaluate a compiled formula without retaining or mutating caller variables."""
    if not isinstance(formula, CompiledFormula):
        raise _invalid(0, "必须传入已编译公式")
    if rounding_mode not in ("ROUND_HALF_UP", "LEGACY_JS_ROUND"):
        raise _invalid(0, "不支持的舍入模式")
    with localcontext(_CONTEXT):
        prepared = _prepare_variables(variables)
        value = _evaluate(formula.root, prepared, rounding_mode)
        if value.copy_abs() > _MAX_MONEY_YUAN:
            raise _invalid(formula.root.position, "计算结果超出安全整数分范围")
        cents = int(_round(value, 2, rounding_mode) * 100)
        if not -MAX_SAFE_CENTS <= cents <= MAX_SAFE_CENTS:
            raise _invalid(formula.root.position, "舍入结果超出安全整数分范围")
        return FormulaResult(
            normalized_variables={key: _decimal_text(item) for key, item in prepared.items()},
            unrounded_yuan=_decimal_text(value),
            amount_cents=cents,
        )


def evaluate_formula(
    expr: str,
    variables: dict[str, Decimal],
    rounding_mode: str = "ROUND_HALF_UP",
) -> FormulaResult:
    return evaluate_compiled(compile_formula(expr), variables, rounding_mode)


def evaluate_legacy_formula(expr: str, variables: dict[str, float]) -> FormulaResult:
    """Use the same safe AST with binary64 operations for imported JS ledgers.

    This is deliberately separate from M4's Decimal arithmetic and ROUND mode:
    historical Number addition/multiplication also rounds at every operation.
    """
    import math
    formula = compile_formula(expr)
    prepared = _prepare_variables({key: Decimal(str(value)) for key, value in variables.items()})
    numbers = {key: float(value) for key, value in prepared.items()}

    def visit(node):
        if node.kind == "number":
            result = float(node.value)
        elif node.kind == "variable":
            result = numbers[node.value]
        else:
            values = tuple(visit(child) for child in node.children)
            if node.kind == "unary":
                result = -values[0] if node.value == "-" else values[0]
            elif node.kind == "binary":
                left, right = values
                if node.value == "+": result = left + right
                elif node.value == "-": result = left - right
                elif node.value == "*": result = left * right
                elif node.value == "/": result = 0.0 if right == 0 else left / right
                else:
                    result = float({">": left > right, "<": left < right, ">=": left >= right,
                                    "<=": left <= right, "==": left == right, "!=": left != right}[node.value])
            elif node.value == "ABS": result = abs(values[0])
            elif node.value == "MIN": result = min(values)
            elif node.value == "MAX": result = max(values)
            elif node.value == "IF": result = values[1] if values[0] else values[2]
            else:
                places = _round_places(Decimal(str(values[1] if len(values) > 1 else 0)), node.position)
                result = float(_round(Decimal(str(values[0])), places, "LEGACY_JS_ROUND"))
        if not math.isfinite(result):
            raise _invalid(node.position, "历史 Number 运算超出安全范围")
        _bounded(Decimal(str(result)), node.position)
        return result

    value = visit(formula.root)
    amount = int(_round(Decimal(str(value)), 2, "LEGACY_JS_ROUND") * 100)
    if not -MAX_SAFE_CENTS <= amount <= MAX_SAFE_CENTS:
        raise _invalid(0, "历史结果超出安全整数分范围")
    return FormulaResult({key: _decimal_text(item) for key, item in prepared.items()}, str(value), amount)
