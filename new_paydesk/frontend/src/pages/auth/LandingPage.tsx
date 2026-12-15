import { useRef, useState, type MouseEvent } from "react";
import { Link } from "react-router-dom";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  CheckCheck,
  CircleCheck,
  Image as ImageIcon,
  Plus,
  ReceiptText,
  Sun,
  Sunrise,
  Sunset,
  Wallet,
} from "lucide-react";
import { usePayDeskTheme } from "@/components/employee/PayDeskUI";
import { chapters, enter, LandingDemo } from "./LandingDemo";
import { sections, useLandingScroll } from "./useLandingScroll";
import "@/styles/landing-page.css";

function Workflow({ jump }: { jump: (index: number) => void }) {
  return (
    <section className="wrap steps" id="workflow" aria-label="四步工作流程">
      <button className="tile" type="button" onClick={() => jump(0)}>
        <div className="visual mini1">
          <div className="mshift sun">
            <Sunrise aria-hidden="true" />
            <div>
              早班 · 苏晴<small>06:00 – 13:00</small>
            </div>
          </div>
          <div className="mshift noon">
            <Sun aria-hidden="true" />
            <div>
              下午班 · 许安<small>13:00 – 18:00</small>
            </div>
          </div>
          <div className="mshift blue">
            <Sunset aria-hidden="true" />
            <div>
              晚班 · 小禾<small>18:00 – 23:00</small>
            </div>
          </div>
        </div>
        <div className="tileTitle">
          1. 门店排班
          <ArrowUpRight aria-hidden="true" />
        </div>
        <p>店长按门店排班，员工打开周表就知道哪天、去哪家店。</p>
      </button>
      <button className="tile" type="button" onClick={() => jump(1)}>
        <div className="visual mini2">
          <div className="sheet">
            <div className="miniHead">
              当班记录 <small>晚班</small>
            </div>
            <div className="docline">
              <ImageIcon aria-hidden="true" />
              上班凭证 <CircleCheck aria-hidden="true" />
            </div>
            <div className="docline">
              <ReceiptText aria-hidden="true" />
              退款记录 <CircleCheck aria-hidden="true" />
            </div>
            <div className="docline">
              <ImageIcon aria-hidden="true" />
              下班凭证 <CircleCheck aria-hidden="true" />
            </div>
          </div>
        </div>
        <div className="tileTitle">
          2. 当班交接
          <ArrowUpRight aria-hidden="true" />
        </div>
        <p>上下班留好凭证，遇到退款、转账等业务，随手记在当班。</p>
      </button>
      <button className="tile" type="button" onClick={() => jump(2)}>
        <div className="visual mini3">
          <div className="sheet">
            <div className="miniHead">核对流水</div>
            <div className="pair">
              上下班差额<b>¥320</b>
            </div>
            <div className="pair">
              退款<b>− ¥20</b>
            </div>
            <div className="pair mtotal">
              计提业绩<b>¥300</b>
            </div>
          </div>
          <div className="stamp">
            <CheckCheck aria-hidden="true" /> 已核对
          </div>
        </div>
        <div className="tileTitle">
          3. 流水核对
          <ArrowUpRight aria-hidden="true" />
        </div>
        <p>对着原始凭证核实每笔进出，确认归属门店和班次。</p>
      </button>
      <button className="tile" type="button" onClick={() => jump(3)}>
        <div className="visual mini4">
          <div className="sheet">
            <div className="little">
              本班工资
              <Wallet aria-hidden="true" />
            </div>
            <b className="sum">¥196.00</b>
            <div className="bar">
              <span></span>
            </div>
            <div className="pair">
              提成比例<b>72%</b>
            </div>
            <div className="pair">
              投流费<b>¥20</b>
            </div>
          </div>
        </div>
        <div className="tileTitle">
          4. 工资核算
          <ArrowUpRight aria-hidden="true" />
        </div>
        <p>按班次核算工资，月底计入奖惩，公布后员工就能查看。</p>
      </button>
    </section>
  );
}

function Team() {
  const [employee, setEmployee] = useState(false);
  const perspective = useRef<HTMLDivElement>(null);
  function selectRole(staff: boolean) {
    setEmployee(staff);
    enter(perspective.current, 0, 10);
  }
  return (
    <section className="wrap team" id="team" aria-labelledby="teamtitle">
      <p className="eyebrow">团队协作</p>
      <h2 id="teamtitle">同一个班次，两种视角</h2>
      <div className="feature">
        {/* Photo from https://www.joinhomebase.com/how-it-works */}
        <div className="photo">
          <img
            loading="lazy"
            src={`${import.meta.env.BASE_URL}assets/login/team-shop.jpg`}
            width="1800"
            height="1201"
            alt="店员在货架与陈列台之间照看门店"
          />
        </div>
        <div className="people">
          <div className="toggle" role="group" aria-label="切换角色">
            <button type="button" aria-pressed={!employee} onClick={() => selectRole(false)}>
              我是店长
            </button>
            <button type="button" aria-pressed={employee} onClick={() => selectRole(true)}>
              我是员工
            </button>
          </div>
          <div id="perspective" aria-live="polite" ref={perspective}>
            <h3>{employee ? "退款凭证，我交过了吗？" : "这笔退款，算在哪一班？"}</h3>
            <p>
              {employee
                ? "回到当班记录，查看退款金额和已交的凭证。需要补充时，按店长的核对意见重新提交。"
                : "按门店和班次打开交接记录，查看小禾上传的退款凭证。确认归属后，再核算这一班的工资。"}
            </p>
            <Link to={employee ? "/register" : "/login"}>
              {employee ? "申请员工账号" : "登录工作台"}
              <ArrowRight aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

function Questions() {
  return (
    <section className="wrap faq" id="questions">
      <div>
        <p className="eyebrow">使用指南</p>
        <h2>常见问题</h2>
      </div>
      <div className="qa">
        <details>
          <summary>
            店长和员工从哪里登录？
            <Plus aria-hidden="true" />
          </summary>
          <p>
            使用同一个登录入口。登录后，店长进入经营总览，员工进入个人工作台。新员工先提交注册申请，经店长审核通过后再使用门店功能。
          </p>
        </details>
        <details>
          <summary>
            同一时段负责两家店，算几个班？
            <Plus aria-hidden="true" />
          </summary>
          <p>排班记作一班。每家门店分别交接、核对并算薪，再合计这一个班的工资。</p>
        </details>
        <details>
          <summary>
            员工和门店设置了不同的提成，按哪个算？
            <Plus aria-hidden="true" />
          </summary>
          <p>
            新班次优先使用员工专属提成。员工没设时跟随门店，门店也没设时使用全局默认值。单独调整的班次和已冻结的工资保留原值。
          </p>
        </details>
        <details>
          <summary>
            什么时候能看到自己的工资？
            <Plus aria-hidden="true" />
          </summary>
          <p>
            店长核算本月工资并公布后，员工可以在「我的工资」查看已公布的月度金额和公布时间。公布不代表已经到账。
          </p>
        </details>
      </div>
    </section>
  );
}

export function LandingPage() {
  usePayDeskTheme("auth");
  const { home, step, activeSection, jump } = useLandingScroll(chapters.length);
  function startDemo(event: MouseEvent<HTMLAnchorElement>) {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    jump(0);
  }
  return (
    <div className="pd-home" id="top" ref={home}>
      <a className="callout" href="#demo" onClick={startDemo}>
        <b>演示</b> 跟着小禾的晚班，了解 PayDesk 怎么用 <ArrowRight aria-hidden="true" />
      </a>
      <header>
        <div className="wrap navline">
          <a href="#top" className="brand" aria-label="PayDesk 首页">
            PayDesk
          </a>
          <nav id="nav" aria-label="页面章节">
            {sections.map(({ id, label }) => (
              <a
                key={id}
                href={"#" + id}
                className={activeSection === id ? "on" : undefined}
                aria-current={activeSection === id ? "location" : undefined}
                onClick={id === "demo" ? startDemo : undefined}
              >
                {label}
              </a>
            ))}
          </nav>
          <div className="account">
            <Link className="btn outline" to="/register">
              员工注册
            </Link>
            <Link className="btn" to="/login">
              登录工作台
            </Link>
          </div>
        </div>
      </header>
      <main>
        <section className="intro" aria-labelledby="headline">
          <div className="wrap big">
            <div className="lead">
              <p className="eyebrow">租号门店管理工作台</p>
              <h1 id="headline">
                从排班到算薪<span className="punc">，</span>
                <br />
                每一班都<span className="accent">清楚</span>
                <span className="punc">。</span>
              </h1>
              <p className="desc">
                员工接班、交凭证，店长对账、算工资。
                <br />
                多家门店的日常，用一个工作台就够了。
              </p>
              <a href="#demo" onClick={startDemo} className="btn heroBtn">
                看看怎么用
                <ArrowDown aria-hidden="true" />
              </a>
            </div>
          </div>
        </section>
        <Workflow jump={jump} />
        <LandingDemo step={step} jump={jump} />
        <Team />
        <Questions />
        <section className="end">
          <div className="wrap">
            <h2>准备好下一班了吗？</h2>
            <div>
              <Link className="btn" to="/login">
                登录工作台
                <ArrowRight aria-hidden="true" />
              </Link>
              <Link className="reg" to="/register">
                员工注册
              </Link>
            </div>
          </div>
        </section>
      </main>
      <footer className="wrap">
        <a className="brand" href="#top">
          PayDesk
        </a>
        <small>© 2026 PayDesk</small>
        <a href="#top">
          回到顶部
          <ArrowUp aria-hidden="true" />
        </a>
      </footer>
    </div>
  );
}
