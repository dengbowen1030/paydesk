import { useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ChevronsDown,
  CircleCheck,
  Clock,
  Image as ImageIcon,
  ListChecks,
  MoonStar,
  ReceiptText,
  RotateCcw,
  Store,
  Sun,
  Sunrise,
  Sunset,
} from "lucide-react";
import { prefersReducedMotion } from "./useLandingScroll";

export const chapters = [
  {
    label: "排班",
    moment: "店长排班",
    title: "晚班，交给小禾",
    description: "店长把小满店周二的晚班排给小禾。打开周表，她就能看到门店和接班时间。",
    surface: "门店班表",
    color: "#eae3fc",
    next: "交接",
  },
  {
    label: "交接",
    moment: "员工交接",
    title: "凭证跟着这一班走",
    description: "小禾上班时记录 1,180 元，晚间退了一笔 20 元，下班时记录 1,500 元。三份凭证都留在这班。",
    surface: "当班记录",
    color: "#dceffb",
    next: "核对",
  },
  {
    label: "核对",
    moment: "店长核对",
    title: "退款从哪一班扣？",
    description: "店长对照凭证，确认退款归这班。上下班差额是 320 元，扣掉 20 元退款，剩下 300 元计提。",
    surface: "店长核对",
    color: "#d8f2e8",
    next: "算薪",
  },
  {
    label: "算薪",
    moment: "工资试算",
    title: "这一班，能拿多少？",
    description: "按示例公式，计提业绩乘以提成比例，再减投流费。拖动比例或勾选免投流费，试试金额怎么变。",
    surface: "本班试算",
    color: "#eee2fd",
    next: "团队协作",
  },
];

function PayExample() {
  const [rate, setRate] = useState(72);
  const [waive, setWaive] = useState(false);
  const fee = waive ? 0 : 20;
  const pay = (300 * rate) / 100 - fee;
  return (
    <>
      <div className="earn">
        <span>本班工资</span>
        <output id="pay">
          {pay < 0 ? "−" : ""}¥{Math.abs(pay).toFixed(2)}
        </output>
      </div>
      <p id="expr">
        ¥300 × {rate}% − ¥{fee}
      </p>
      <div className="slider">
        <label htmlFor="ratio">提成比例</label>
        <b id="pct">{rate}%</b>
        <input
          type="range"
          min="0"
          max="100"
          value={rate}
          id="ratio"
          aria-valuetext={rate + "%"}
          onChange={(event) => setRate(event.currentTarget.valueAsNumber)}
        />
      </div>
      <div className="payfoot">
        <label>
          <input
            type="checkbox"
            id="waive"
            checked={waive}
            onChange={(event) => setWaive(event.currentTarget.checked)}
          />
          免投流费
        </label>
        <button
          type="button"
          id="reset"
          onClick={() => {
            setRate(72);
            setWaive(false);
          }}
        >
          <RotateCcw aria-hidden="true" />
          还原示例
        </button>
      </div>
    </>
  );
}

function StepControls({ step, jump }: DemoProps) {
  function handleKeys(event: KeyboardEvent<HTMLDivElement>) {
    const buttons = event.currentTarget.querySelectorAll("button");
    const index = Array.from(buttons).indexOf(event.target as HTMLButtonElement);
    let next: number;
    switch (event.key) {
      case "Home":
        next = 0;
        break;
      case "End":
        next = buttons.length - 1;
        break;
      case "ArrowRight":
        next = (index + 1) % buttons.length;
        break;
      case "ArrowLeft":
        next = (index + buttons.length - 1) % buttons.length;
        break;
      default:
        return;
    }
    event.preventDefault();
    buttons[next].focus({ preventScroll: true });
    jump(next);
  }
  return (
    <div
      className="track"
      role="group"
      aria-label="切换演示步骤"
      style={{ "--active": step } as CSSProperties}
      onKeyDown={handleKeys}
    >
      {chapters.map(({ label }, i) => (
        <button type="button" key={label} aria-pressed={step === i} onClick={() => jump(i)}>
          {label}
        </button>
      ))}
    </div>
  );
}

export function enter(element: Element | null, x: number, y: number, delay = 0) {
  if (!element?.animate || prefersReducedMotion()) return;
  element.getAnimations().forEach((animation) => animation.cancel());
  element.animate(
    [
      { opacity: 0.05, transform: `translate3d(${x}px,${y}px,0)` },
      { opacity: 1, transform: "translate3d(0,0,0)" },
    ],
    { duration: 520, delay, easing: "cubic-bezier(.16,.78,.24,1)", fill: "backwards" },
  );
}

type DemoProps = { step: number; jump: (index: number) => void };

export function LandingDemo({ step, jump }: DemoProps) {
  const chapter = chapters[step];
  const stage = useRef<HTMLDivElement>(null);
  const previous = useRef(step);
  useLayoutEffect(() => {
    const direction = Math.sign(step - previous.current);
    previous.current = step;
    if (!direction || !stage.current) return;
    enter(stage.current.querySelector(".window"), direction * 54, 0);
    enter(stage.current.querySelector(".extext"), 0, direction * 18);
    stage.current
      .querySelector(".screen:not([hidden])")
      ?.querySelectorAll(".roster > div, .logs > div, .rows > div, .earn, .slider")
      .forEach((row, i) => enter(row, direction * 15, 4, i * 63 + 45));
  }, [step]);
  return (
    <section id="demo" aria-labelledby="demotitle">
      <div id="pin">
        <div className="wrap pinbody">
          <div className="demoTop">
            <p className="eyebrow">功能演示</p>
            <h2 id="demotitle">小禾的晚班，怎么算工资？</h2>
          </div>
          <StepControls step={step} jump={jump} />
          <div className="stage" ref={stage}>
            <div className="explain">
              <div className="extext" aria-live="polite" aria-atomic="true">
                <div className="counter">
                  <b id="stepno">0{step + 1}</b> / 0{chapters.length}{" "}
                  <span id="moment">{chapter.moment}</span>
                </div>
                <h3 id="how">{chapter.title}</h3>
                <p id="why">{chapter.description}</p>
              </div>
              <div className="actions">
                <button
                  type="button"
                  id="prev"
                  className="prev"
                  aria-label="上一步"
                  disabled={step === 0}
                  onClick={() => jump(step - 1)}
                >
                  <ArrowLeft aria-hidden="true" />
                </button>
                <button type="button" id="next" onClick={() => jump(step + 1)}>
                  <span>{step === chapters.length - 1 ? "看团队协作" : "下一步 · " + chapter.next}</span>
                  <ArrowRight aria-hidden="true" />
                </button>
              </div>
            </div>
            <div className="stageArt" id="stageArt" style={{ "--mat": chapter.color } as CSSProperties}>
              <div className="window">
                <div className="windowTop">
                  <b id="surface">{chapter.surface}</b>
                  <span>示例数据</span>
                </div>
                <section className="screen" id="scene0" aria-label="门店班表" hidden={step !== 0}>
                  <div className="hd">
                    <Store aria-hidden="true" /> 小满店 <small>12 月 15 日 · 周二</small>
                  </div>
                  <div className="roster">
                    <div className="sun">
                      <Sunrise aria-hidden="true" />
                      早班<span>06:00 – 13:00</span>
                      <b>苏晴</b>
                    </div>
                    <div className="noon">
                      <Sun aria-hidden="true" />
                      下午班<span>13:00 – 18:00</span>
                      <b>许安</b>
                    </div>
                    <div className="blue">
                      <Sunset aria-hidden="true" />
                      晚班<span>18:00 – 23:00</span>
                      <b>小禾</b>
                    </div>
                    <div className="vio">
                      <MoonStar aria-hidden="true" />
                      凌晨班<span>23:00 – 次日 06:00</span>
                      <b>阿杰</b>
                    </div>
                  </div>
                </section>
                <section className="screen" id="scene1" aria-label="员工交接凭证" hidden={step !== 1}>
                  <div className="hd">
                    <Clock aria-hidden="true" /> 小禾 · 晚班 <small>小满店</small>
                  </div>
                  <div className="logs">
                    <div>
                      <time>18:00</time>
                      <ImageIcon aria-hidden="true" />
                      <div>
                        上班凭证<small>上班数据 ¥1,180.00</small>
                      </div>
                      <CircleCheck aria-hidden="true" />
                    </div>
                    <div>
                      <time>20:15</time>
                      <ReceiptText aria-hidden="true" />
                      <div>
                        退款记录<small>退款 ¥20.00 · 已附凭证</small>
                      </div>
                      <CircleCheck aria-hidden="true" />
                    </div>
                    <div>
                      <time>23:00</time>
                      <ImageIcon aria-hidden="true" />
                      <div>
                        下班凭证<small>下班数据 ¥1,500.00</small>
                      </div>
                      <CircleCheck aria-hidden="true" />
                    </div>
                  </div>
                </section>
                <section className="screen" id="scene2" aria-label="核算计提业绩" hidden={step !== 2}>
                  <div className="hd">
                    <ListChecks aria-hidden="true" /> 晚班流水 <small className="ok">已核对</small>
                  </div>
                  <div className="rows">
                    <div className="pair">
                      下班数据<b>¥1,500.00</b>
                    </div>
                    <div className="pair">
                      上班数据<b>− ¥1,180.00</b>
                    </div>
                    <div className="pair">
                      本班退款<b>− ¥20.00</b>
                    </div>
                    <div className="pair total">
                      计提业绩<b>¥300.00</b>
                    </div>
                  </div>
                </section>
                <section className="screen" id="scene3" aria-label="本班工资试算" hidden={step !== 3}>
                  <PayExample />
                </section>
              </div>
            </div>
          </div>
          <div className="scrollhint">
            <ChevronsDown aria-hidden="true" />
            <span id="hint">向下滑动，继续看{chapter.next}</span>
          </div>
        </div>
        <div className="film">
          <div />
        </div>
      </div>
    </section>
  );
}
