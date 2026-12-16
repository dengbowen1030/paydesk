import { Fragment, useEffect, useRef, useState, type KeyboardEvent } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Columns2,
  Expand,
  Image,
  Images,
  Minus,
  Plus,
  Sunrise,
  Sunset,
  Table2,
  X,
  ZoomIn,
} from "lucide-react";
import { m3Api } from "@/api/m3";
import type { M4Schemas } from "@/api/m4";
import { money } from "@/components/pay/ManagerPay";
import { formatBeijingDateTime, formatCents } from "@/lib/format";
import { ReviewDialog } from "./ReviewDialog";
import { amountError, reviewAmounts, reviewMoney, type useEmployerReviewsData } from "./useEmployerReviewsData";
import "./review-proofs.css";

type Shop = M4Schemas["ReviewShopItem"];
type Props = { d: ReturnType<typeof useEmployerReviewsData>; shop: Shop; locked: boolean };
const phases = ["start", "end"] as const;
type Phase = (typeof phases)[number];
const names = { start: "上班", end: "下班" };
const fields = [
  { key: "Shipped", name: "已经发货", label: "发货金额（元）" },
  { key: "Traded", name: "交易成功", label: "交易金额（元）" },
  { key: "Extra", name: "额外金额", label: "额外金额（元）" },
] as const;
const layouts = [
  { key: "pair", label: "双图对照", Icon: Columns2 },
  { key: "single", label: "大图录入", Icon: Image },
  { key: "grid", label: "表格速核", Icon: Table2 },
] as const;
type Layout = (typeof layouts)[number]["key"];
type Picture = { phase: Phase; title: string; url: string };

function fieldName(field: (typeof fields)[number]) {
  return (
    <span>
      {field.name}
      {field.key === "Extra" && <small className="rv-optional">选填</small>}
    </span>
  );
}

function PictureButton({
  picture,
  label,
  scale,
  open,
}: {
  picture: Picture;
  label: string;
  scale?: number;
  open: (event: React.MouseEvent<HTMLButtonElement>) => void;
}) {
  const [failed, setFailed] = useState(false);
  const size = scale && !failed ? scale * 100 + "%" : undefined;
  return (
    <button
      type="button"
      className={failed ? "rv-missing" : scale ? undefined : "shot"}
      aria-label={failed ? "重新加载" + names[picture.phase] + "凭证" : label}
      style={size ? { width: size, height: size } : undefined}
      onClick={failed ? () => setFailed(false) : open}
    >
      {failed ? (
        "图片加载失败，重新加载"
      ) : (
        <img src={picture.url} alt={picture.title} onError={() => setFailed(true)} />
      )}
    </button>
  );
}

// 同一位置按原图坐标对齐，先去掉 object-fit: contain 留下的空白边。
function fittedImage(image: HTMLImageElement) {
  const box = image.getBoundingClientRect();
  const scale = Math.min(box.width / image.naturalWidth, box.height / image.naturalHeight);
  const width = image.naturalWidth * scale;
  const height = image.naturalHeight * scale;
  return {
    image,
    box,
    scale,
    width,
    height,
    x: box.x + (box.width - width) / 2,
    y: box.y + (box.height - height) / 2,
  };
}

function ProofLens() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const overlay = root.current!;
    const area = overlay.parentElement!;
    const lenses = Array.from(overlay.querySelectorAll<HTMLCanvasElement>("canvas"));
    const highlights = overlay.querySelectorAll<HTMLElement>(".area");
    const hide = () => {
      overlay.hidden = true;
    };
    const move = (event: PointerEvent) => {
      if (
        event.pointerType === "touch" ||
        event.buttons ||
        !(event.target instanceof HTMLImageElement) ||
        !event.target.closest(".shot") ||
        !area.parentElement?.querySelector<HTMLElement>("#linkZoom")?.offsetWidth
      ) {
        hide();
        return;
      }
      const images = Array.from(area.querySelectorAll<HTMLImageElement>(".shot img"));
      if (images.length !== 2 || images.some((image) => !image.naturalWidth || !image.naturalHeight))
        return hide();
      const shots = images.map(fittedImage);
      const source = shots.find((shot) => shot.image === event.target);
      if (!source || shots.some((shot) => !shot.scale)) return hide();
      const x = (event.clientX - source.x) / source.width;
      const y = (event.clientY - source.y) / source.height;
      if (x < 0 || x > 1 || y < 0 || y > 1) return hide();
      const width = Math.min(228, Math.floor(source.box.width - 29)),
        height = 102;
      if (width < 1) return hide();
      const density = window.devicePixelRatio || 1;
      shots.forEach((shot, index) => {
        const { box, image, scale } = shot;
        const zoom = Math.max(1.18, scale * 2.4, width / image.naturalWidth, height / image.naturalHeight);
        const sw = width / zoom,
          sh = height / zoom;
        const left = Math.max(0, Math.min(x * image.naturalWidth - sw / 2, image.naturalWidth - sw));
        const top = Math.max(0, Math.min(y * image.naturalHeight - sh / 2, image.naturalHeight - sh));
        const canvas = lenses[index];
        if (canvas.width !== Math.round(width * density)) canvas.width = Math.round(width * density);
        if (canvas.height !== Math.round(height * density)) canvas.height = Math.round(height * density);
        const ctx = canvas.getContext("2d");
        ctx?.clearRect(0, 0, canvas.width, canvas.height);
        ctx?.drawImage(image, left, top, sw, sh, 0, 0, canvas.width, canvas.height);
        Object.assign(canvas.style, { width: width + "px", height: height + "px" });
        Object.assign(canvas.parentElement!.style, {
          left: box.x + (box.width - width - 20) / 2 + "px",
          top: (box.top > 230 ? box.top - 156 : box.bottom + 10) + "px",
        });
        Object.assign(highlights[index].style, {
          left: shot.x + left * scale + "px",
          top: shot.y + top * scale + "px",
          width: sw * scale + "px",
          height: sh * scale + "px",
        });
      });
      overlay.hidden = false;
    };
    area.addEventListener("pointermove", move);
    area.addEventListener("pointerleave", hide);
    window.addEventListener("pointerdown", hide);
    window.addEventListener("scroll", hide, true);
    window.addEventListener("resize", hide);
    window.addEventListener("blur", hide);
    return () => {
      area.removeEventListener("pointermove", move);
      area.removeEventListener("pointerleave", hide);
      window.removeEventListener("pointerdown", hide);
      window.removeEventListener("scroll", hide, true);
      window.removeEventListener("resize", hide);
      window.removeEventListener("blur", hide);
    };
  }, []);
  return (
    <div id="lens" ref={root} hidden aria-hidden="true">
      {phases.map((phase) => (
        <div key={phase}>
          <div className="glass">
            <b>{names[phase]}凭证</b>
            <canvas />
          </div>
          <span className="area" />
        </div>
      ))}
    </div>
  );
}

function ProofGallery({
  pictures,
  current,
  select,
  close,
}: {
  pictures: Picture[];
  current: Picture;
  select: (picture: Picture) => void;
  close: () => void;
}) {
  const viewer = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const index = pictures.indexOf(current);
  const move = (step: number) => {
    const next = pictures[index + step];
    if (next) {
      setScale(1);
      select(next);
    }
  };
  function magnify(factor: number, point?: { clientX: number; clientY: number }) {
    const area = viewer.current!;
    const rect = area.getBoundingClientRect();
    const x = point ? point.clientX - rect.left : area.clientWidth / 2;
    const y = point ? point.clientY - rect.top : area.clientHeight / 2;
    const next = Math.min(4, Math.max(1, factor));
    const left = ((area.scrollLeft + x) * next) / scale - x,
      top = ((area.scrollTop + y) * next) / scale - y;
    setScale(next);
    requestAnimationFrame(() => area.scrollTo(left, top));
  }
  return (
    <ReviewDialog
      title={current.title}
      close={close}
      className="lightbox"
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault();
          move(e.key === "ArrowLeft" ? -1 : 1);
        }
      }}
    >
      <div className={"viewer" + (scale > 1 ? " zoom" : "")} ref={viewer}>
        <PictureButton
          key={current.url}
          picture={current}
          label={scale === 1 ? "放大原图" : "适应窗口"}
          scale={scale}
          open={(e) => magnify(scale === 1 ? 2 : 1, e.detail ? e : undefined)}
        />
      </div>
      <div className="row viewerTools">
        {pictures.length > 1 && (
          <>
            <button
              type="button"
              className="bare"
              aria-label="上一张凭证"
              disabled={!index}
              onClick={() => move(-1)}
            >
              <ChevronLeft />
            </button>
            <strong aria-live="polite">
              {index + 1} / {pictures.length}
            </strong>
            <button
              type="button"
              className="bare"
              aria-label="下一张凭证"
              disabled={index === pictures.length - 1}
              onClick={() => move(1)}
            >
              <ChevronRight />
            </button>
          </>
        )}
        <span className="grow" />
        <button
          type="button"
          className="bare"
          aria-label="缩小"
          disabled={scale === 1}
          onClick={() => magnify(scale - 0.5)}
        >
          <Minus />
        </button>
        <strong>{scale * 100}%</strong>
        <button
          type="button"
          className="bare"
          aria-label="放大"
          disabled={scale === 4}
          onClick={() => magnify(scale + 0.5)}
        >
          <Plus />
        </button>
        <button type="button" className="btn ghost" onClick={() => magnify(1)}>
          适应窗口
        </button>
      </div>
    </ReviewDialog>
  );
}

const prefKey = "paydesk.reviews.proofs";
function getPreferences(): { view: Layout; lens: boolean } {
  try {
    const saved = JSON.parse(localStorage.getItem(prefKey) || "null");
    if (layouts.some((layout) => layout.key === saved?.view))
      return { view: saved.view, lens: saved.lens !== false };
  } catch {
    /* Storage can be disabled. */
  }
  return { view: "pair", lens: true };
}

export function ReviewProofs({ d, shop, locked }: Props) {
  const [{ view, lens }, setPreferences] = useState(getPreferences);
  const [phase, setPhase] = useState<Phase>("start");
  const [selectedUrl, selectPicture] = useState("");
  const [positions, setPositions] = useState({ start: 0, end: 0 });
  const section = useRef<HTMLElement>(null);
  const draft = d.drafts[shop.shopId];
  const { values, diff, invalid, itemError, extraTotals } = reviewAmounts(draft);
  const startSize = fields.length + draft.startExtraItems.length * 2;
  const totalSize = startSize + fields.length + draft.endExtraItems.length * 2;
  const readOnly = shop.status === "checked";
  const proofs = {
    start: shop.proofs.find((p) => p.phase === "start"),
    end: shop.proofs.find((p) => p.phase === "end"),
  };
  const pictures = phases.flatMap((phase) => {
    const proof = proofs[phase];
    if (!proof) return [];
    return [proof.mainFileId, ...proof.extraFileIds].map((id) => ({
      phase,
      title: shop.shopName + " · " + names[phase] + "凭证",
      url: m3Api.getProofFileUrl(id),
    }));
  });
  const selected = pictures.find((p) => p.url === selectedUrl);
  function prefer(view: Layout, lens: boolean) {
    setPreferences({ view, lens });
    try {
      localStorage.setItem(prefKey, JSON.stringify({ view, lens }));
    } catch {
      /* Session only. */
    }
  }
  function advance(e: KeyboardEvent<HTMLInputElement>, position: number) {
    if (e.key !== "Enter" || e.nativeEvent.isComposing || readOnly || locked) return;
    e.preventDefault();
    if (position === totalSize - 1) {
      section.current?.closest(".rv")?.querySelector<HTMLButtonElement>('[data-do="confirm"]')?.focus();
      return;
    }
    if (view === "single" && position === startSize - 1) setPhase("end");
    requestAnimationFrame(() => {
      const next = section.current?.querySelector<HTMLInputElement>('[data-k="' + (position + 1) + '"]');
      next?.focus();
      next?.select();
    });
  }
  function input(side: Phase, index: number) {
    const field = fields[index];
    const key = `${side}${field.key}` as const;
    const extra = field.key === "Extra";
    const value = draft[key],
      position = (side === "start" ? 0 : startSize) + index;
    return (
      <span className="money">
        <span>¥</span>
        <input
          aria-label={names[side] + field.label}
          inputMode={extra ? "text" : "decimal"}
          autoComplete="off"
          placeholder={readOnly ? "—" : "请输入"}
          aria-describedby={extra && !readOnly ? "rv-extra-hint" : undefined}
          value={value}
          readOnly={readOnly}
          disabled={locked}
          data-k={position}
          aria-invalid={Boolean(value.trim()) && reviewMoney(value, extra) === null}
          onChange={(e) => d.patch(shop.shopId, { [key]: e.currentTarget.value })}
          onKeyDown={(e) => advance(e, position)}
        />
      </span>
    );
  }
  function extraFields(side: Phase) {
    const key = `${side}ExtraItems` as const;
    const rows = draft[key];
    if (readOnly && !rows.length) return null;
    const base = (side === "start" ? 0 : startSize) + fields.length;
    function focusLine(index: number) {
      const position = index < 0 ? base - 1 : base + index * 2;
      requestAnimationFrame(() => {
        section.current?.querySelector<HTMLInputElement>(`[data-k="${position}"]`)?.focus();
      });
    }
    function add() {
      const row = { id: crypto.randomUUID(), name: "", amount: "" };
      d.patch(shop.shopId, { [key]: [...rows, row] });
      focusLine(rows.length);
    }
    function update(id: string, field: "name" | "amount", value: string) {
      d.patch(shop.shopId, {
        [key]: rows.map(row => row.id === id ? { ...row, [field]: value } : row),
      });
    }
    function remove(index: number) {
      d.patch(shop.shopId, { [key]: rows.filter((_, i) => i !== index) });
      focusLine(Math.min(index, rows.length - 2));
    }
    return (
      <div className="rv-extras">
        <div className="rv-extra-toolbar">
          {rows.length > 0 && (
            <span>额外小计 <b className="num">{money(extraTotals[side])}</b></span>
          )}
          {!readOnly && (
            <button type="button" className="rv-add-extra" aria-label={`添加${names[side]}额外金额`}
              disabled={locked} onClick={add}>
              <Plus aria-hidden="true" />添加明细
            </button>
          )}
        </div>
        {rows.map((row, index) => {
          const label = `${names[side]}额外金额第${index + 1}项`;
          const pos = base + index * 2;
          const cents = reviewMoney(row.amount, true);
          return readOnly ? (
            <div className="rv-extra-saved" key={row.id}>
              <span>{row.name}</span><b className="num">{money(cents, true)}</b>
            </div>
          ) : (
            <div className="rv-extra-row" key={row.id}>
              <input className="rv-extra-name" type="text" aria-label={label + "类型"}
                placeholder="输入类型" maxLength={50} autoComplete="off" disabled={locked}
                value={row.name} data-k={pos}
                aria-invalid={!!row.amount.trim() && !row.name.trim()}
                onChange={e => update(row.id, "name", e.currentTarget.value)}
                onKeyDown={e => advance(e, pos)} />
              <span className="money">
                <span>¥</span>
                <input aria-label={label + "金额（元）"} placeholder="请输入" inputMode="text"
                  autoComplete="off" disabled={locked} value={row.amount} data-k={pos + 1}
                  aria-invalid={!!row.amount.trim() && cents === null}
                  onChange={e => update(row.id, "amount", e.currentTarget.value)}
                  onKeyDown={e => advance(e, pos + 1)} />
              </span>
              <button type="button" className="rv-remove-extra" aria-label={"删除" + label}
                title="删除明细" disabled={locked} onClick={() => remove(index)}>
                <X aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    );
  }
  function currentPicture(side: Phase) {
    const list = pictures.filter((p) => p.phase === side);
    return list[positions[side]] ?? list[0];
  }
  function photo(side: Phase) {
    const picture = currentPicture(side);
    if (!picture) return <div className="rv-missing">暂无{names[side]}凭证</div>;
    const list = pictures.filter((p) => p.phase === side);
    const i = list.indexOf(picture);
    return (
      <>
        <PictureButton
          key={picture.url}
          picture={picture}
          label={"放大" + names[side] + "凭证"}
          open={() => selectPicture(picture.url)}
        />
        {list.length > 1 && (
          <div className="row rv-pages">
            <button
              type="button"
              className="bare"
              aria-label={names[side] + "上一张凭证"}
              disabled={!i}
              onClick={() => setPositions({ ...positions, [side]: i - 1 })}
            >
              <ChevronLeft />
            </button>
            <small>
              {i + 1} / {list.length}
            </small>
            <button
              type="button"
              className="bare"
              aria-label={names[side] + "下一张凭证"}
              disabled={i === list.length - 1}
              onClick={() => setPositions({ ...positions, [side]: i + 1 })}
            >
              <ChevronRight />
            </button>
          </div>
        )}
        {proofs[side]?.note && <p className="rv-proof-note">{proofs[side]?.note}</p>}
      </>
    );
  }
  function article(side: Phase) {
    const proof = proofs[side],
      picture = currentPicture(side);
    const total = (
      <div className="sum row">
        <span>{names[side]}合计</span>
        <strong className="num">{money(values[`${side}Cents`])}</strong>
      </div>
    );
    return (
      <article key={side}>
        <div className={"phase row " + side}>
          {side === "start" ? <Sunrise /> : <Sunset />}
          <h3>{names[side]}凭证</h3>
          <span className="grow" />
          {proof && (
            <small title={proof.submitterName}>{formatBeijingDateTime(proof.updatedAt).slice(-8)} 提交</small>
          )}
          {picture && (
            <button
              type="button"
              className="bare"
              aria-label={"查看" + names[side] + "原图"}
              onClick={() => selectPicture(picture.url)}
            >
              <Expand />
            </button>
          )}
        </div>
        {photo(side)}
        <div className="fields">
          {fields.map((field, i) => (
            <label key={field.key}>
              {fieldName(field)}
              {input(side, i)}
            </label>
          ))}
          {view === "single" && total}
        </div>
        {extraFields(side)}
        {view === "pair" && total}
      </article>
    );
  }
  return (
    <section className="panel proofs" ref={section}>
      <div className="sectionhead row">
        <h2>
          <Images />
          上下班凭证
        </h2>
        {view !== "single" && (
          <button
            type="button"
            id="linkZoom"
            aria-pressed={lens}
            disabled={!proofs.start || !proofs.end}
            onClick={() => prefer(view, !lens)}
          >
            <ZoomIn />
            同步放大
          </button>
        )}
        <div className="grow" />
        <div className="segment row" role="group" aria-label="凭证布局">
          {layouts.map(({ key, label, Icon }) => (
            <button
              type="button"
              key={key}
              data-view={key}
              aria-pressed={view === key}
              onClick={() => prefer(key, lens)}
            >
              <Icon />
              {label}
            </button>
          ))}
        </div>
      </div>
      <div id="proofArea">
        {view === "pair" && <div className="pair">{phases.map(article)}</div>}
        {view === "single" && (
          <div className="big">
            <div className="row singleNav">
              {phases.map((side) => (
                <button type="button" key={side} aria-pressed={side === phase} onClick={() => setPhase(side)}>
                  {names[side]} <b className="num">{money(values[`${side}Cents`])}</b>
                </button>
              ))}
            </div>
            {article(phase)}
          </div>
        )}
        {view === "grid" && (
          <>
            <div className="sheet-pics">
              {phases.map((side) => (
                <div key={side}>{photo(side)}</div>
              ))}
            </div>
            <div className="rv-amount-sheet">
              <table className="sheet" aria-label="上下班金额速核">
                <thead>
                  <tr>
                    <th>凭证</th>
                    {fields.map((f) => (
                      <th key={f.key}>{fieldName(f)}</th>
                    ))}
                    <th>合计</th>
                  </tr>
                </thead>
                <tbody>
                  {phases.map((side) => (
                    <Fragment key={side}>
                      <tr>
                        <td>
                          <button
                            type="button"
                            disabled={!proofs[side]}
                            onClick={() => selectPicture(currentPicture(side).url)}
                          >
                            {names[side]}
                            <ZoomIn />
                          </button>
                        </td>
                        {fields.map((f, i) => (
                          <td key={f.key}>{input(side, i)}</td>
                        ))}
                        <td className="num">{money(values[`${side}Cents`])}</td>
                      </tr>
                      {(!readOnly || draft[`${side}ExtraItems`].length > 0) && (
                        <tr className="rv-extra-table-row">
                          <td colSpan={4}>{extraFields(side)}</td><td />
                        </tr>
                      )}
                    </Fragment>
                  ))}
                  <tr>
                    <td>变动</td>
                    {fields.map((f) => {
                      const a = f.key === "Extra" ? extraTotals.start : values[`start${f.key}Cents`];
                      const b = f.key === "Extra" ? extraTotals.end : values[`end${f.key}Cents`];
                      return (
                        <td className="num" key={f.key}>
                          {money(a === null || b === null ? null : b - a)}
                        </td>
                      );
                    })}
                    <td className="num">{money(diff)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </>
        )}
        {view !== "single" && lens && !selected && proofs.start && proofs.end && <ProofLens />}
      </div>
      {(invalid || itemError) && (
        <div className="err" role="alert">
          {itemError || amountError}
        </div>
      )}
      <div className="delta row" aria-live="polite">
        <span>上下班差额</span>
        <span className="equation num">
          {values.startCents !== null &&
            values.endCents !== null &&
            formatCents(values.endCents, { showSymbol: false }) +
              " − " +
              (values.startCents < 0
                ? "(" + formatCents(values.startCents, { showSymbol: false }) + ")"
                : formatCents(values.startCents, { showSymbol: false })) +
              " ="}
        </span>
        <strong className="num">{money(diff)}</strong>
      </div>
      {!readOnly && (
        <p id="rv-extra-hint" className="rv-extra-hint">
          额外金额可填正负数，留空按 0 元计算。
        </p>
      )}
      {selected && (
        <ProofGallery
          pictures={pictures}
          current={selected}
          select={(picture) => selectPicture(picture.url)}
          close={() => selectPicture("")}
        />
      )}
    </section>
  );
}
