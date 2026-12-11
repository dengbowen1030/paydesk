/* =========================================================
   formula.js — 工资计算公式引擎（词法 / 语法 / 求值）
   ========================================================= */
const VAR_MAP = {
  'a':'commute','上下班':'commute',
  'b':'refund','退款':'refund',
  'c':'transfer','转账':'transfer',
  'd':'commission','佣金':'commission',
  'e':'deposit','存款':'deposit',
  'f':'cost','成本':'cost',
  'g':'afterSales','售后':'afterSales',
  'r':'rate','提成比例':'rate','提成':'rate',
  't':'adSpend','投流':'adSpend','投流费':'adSpend'
};
const FUNCS = {
  'ROUND': function(x,n){ const p=Math.pow(10,(n===undefined||n===null)?0:n); return Math.round((x+Number.EPSILON)*p)/p; },
  'MIN': function(){ return Math.min.apply(null, arguments); },
  'MAX': function(){ return Math.max.apply(null, arguments); },
  'ABS': function(x){ return Math.abs(x); },
  'IF': function(c,a,b){ return c ? a : b; }
};
function tokenize(src){
  const tokens=[]; let i=0;
  const isDigit=c=>c>='0'&&c<='9';
  const isIdStart=c=>/[A-Za-z_一-鿿]/.test(c);
  const isId=c=>/[A-Za-z0-9_一-鿿]/.test(c);
  while(i<src.length){
    const c=src[i];
    if(c===' '||c==='\t'||c==='\n'||c==='\r'){ i++; continue; }
    if(isDigit(c)||(c==='.'&&isDigit(src[i+1]))){
      let j=i; while(j<src.length&&(isDigit(src[j])||src[j]==='.')) j++;
      tokens.push({t:'num',v:parseFloat(src.slice(i,j))}); i=j; continue;
    }
    if(isIdStart(c)){
      let j=i; while(j<src.length&&isId(src[j])) j++;
      tokens.push({t:'id',v:src.slice(i,j)}); i=j; continue;
    }
    if(c==='>'||c==='<'){
      if(src[i+1]==='='){ tokens.push({t:'op',v:c+'='}); i+=2; } else { tokens.push({t:'op',v:c}); i++; }
      continue;
    }
    if(c==='='&&src[i+1]==='='){ tokens.push({t:'op',v:'=='}); i+=2; continue; }
    if(c==='!'&&src[i+1]==='='){ tokens.push({t:'op',v:'!='}); i+=2; continue; }
    if(c==='('){ tokens.push({t:'lparen'}); i++; continue; }
    if(c===')'){ tokens.push({t:'rparen'}); i++; continue; }
    if(c===','){ tokens.push({t:'comma'}); i++; continue; }
    if('+-*/'.includes(c)){ tokens.push({t:'op',v:c}); i++; continue; }
    throw new Error('无法识别的字符: '+c);
  }
  return tokens;
}
function parseFormula(src){
  const toks=tokenize(src); let pos=0;
  const peek=()=>toks[pos]; const next=()=>toks[pos++];
  function parseExpr(){ return parseCompare(); }
  function parseCompare(){
    let left=parseAdd();
    while(peek()&&peek().t==='op'&&['>','<','>=','<=','==','!='].includes(peek().v)){
      const op=next().v; const right=parseAdd();
      left={type:'cmp',op,left,right};
    }
    return left;
  }
  function parseAdd(){
    let left=parseMul();
    while(peek()&&peek().t==='op'&&(peek().v==='+'||peek().v==='-')){
      const op=next().v; const right=parseMul();
      left={type:'bin',op,left,right};
    }
    return left;
  }
  function parseMul(){
    let left=parseUnary();
    while(peek()&&peek().t==='op'&&(peek().v==='*'||peek().v==='/')){
      const op=next().v; const right=parseUnary();
      left={type:'bin',op,left,right};
    }
    return left;
  }
  function parseUnary(){
    if(peek()&&peek().t==='op'&&peek().v==='-'){ next(); return {type:'neg',arg:parseUnary()}; }
    if(peek()&&peek().t==='op'&&peek().v==='+'){ next(); return parseUnary(); }
    return parsePrimary();
  }
  function parsePrimary(){
    const tk=peek();
    if(!tk) throw new Error('公式不完整');
    if(tk.t==='num'){ next(); return {type:'num',v:tk.v}; }
    if(tk.t==='lparen'){
      next(); const e=parseExpr();
      if(!peek()||peek().t!=='rparen') throw new Error('缺少右括号');
      next(); return e;
    }
    if(tk.t==='id'){
      next();
      if(peek()&&peek().t==='lparen'){
        next(); const args=[];
        if(peek()&&peek().t!=='rparen'){
          args.push(parseExpr());
          while(peek()&&peek().t==='comma'){ next(); args.push(parseExpr()); }
        }
        if(!peek()||peek().t!=='rparen') throw new Error('函数缺少右括号');
        next();
        return {type:'call',name:tk.v.toUpperCase(),args};
      }
      return {type:'var',name:tk.v};
    }
    throw new Error('无法解析该符号');
  }
  const ast=parseExpr();
  if(pos<toks.length) throw new Error('公式末尾有多余内容');
  return ast;
}
function evalAst(node, vars){
  switch(node.type){
    case 'num': return node.v;
    case 'var': {
      const key = VAR_MAP[node.name]!==undefined ? VAR_MAP[node.name] : node.name;
      if(vars[key]===undefined) throw new Error('未知变量: '+node.name);
      return vars[key];
    }
    case 'neg': return -evalAst(node.arg,vars);
    case 'bin': {
      const l=evalAst(node.left,vars), r=evalAst(node.right,vars);
      switch(node.op){ case '+':return l+r; case '-':return l-r; case '*':return l*r; case '/':return r===0?0:l/r; }
    }
    case 'cmp': {
      const l=evalAst(node.left,vars), r=evalAst(node.right,vars);
      switch(node.op){ case '>':return l>r; case '<':return l<r; case '>=':return l>=r; case '<=':return l<=r; case '==':return l===r; case '!=':return l!==r; }
    }
    case 'call': {
      const fn=FUNCS[node.name];
      if(!fn) throw new Error('未知函数: '+node.name);
      const args=node.args.map(a=>evalAst(a,vars));
      return fn.apply(null,args);
    }
  }
}
function runFormula(expr, vars){
  const ast=parseFormula(expr);
  return round2(evalAst(ast, vars));
}
