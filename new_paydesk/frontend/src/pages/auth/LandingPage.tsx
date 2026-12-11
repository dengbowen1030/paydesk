import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { usePayDeskTheme } from "@/components/employee/PayDeskUI";
import "@/styles/auth-design.css";
const capabilities = [
  {
    image: "b3f07.png",
    title: "01  排班安排",
    lines: ["安排门店班次，查看员工周表", "把每日排班安排得井井有条"],
  },
  {
    image: "0e32f.png",
    title: "02  交接核对",
    lines: ["留存上下班凭证，核对当班记录", "让每次交接有据可循"],
  },
  {
    image: "e2208.png",
    title: "03  工资查看",
    lines: ["查看工资明细，了解发放记录", "让每一笔收入清清楚楚"],
  },
];
export function LandingPage() {
  usePayDeskTheme("auth");
  return (
    <div className="paydesk-theme pd-landing">
      <header className="pd-landing-header">
        <Link to="/" className="pd-brand">
          PayDesk
        </Link>
        <nav aria-label="账号入口">
          <Button asChild variant="outline">
            <Link to="/login">登录</Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/register">注册</Link>
          </Button>
        </nav>
      </header>
      <main>
        <section className="pd-hero">
          <p className="pd-hero-kicker">门店管理，简单一点</p>
          <h1>
            让排班有序
            <br />
            让经营从容
          </h1>
          <p className="pd-hero-summary">
            从排班安排、交接核对，到工资查看
            <br />
            门店日常，一个工作台就够了
          </p>
          <Button className="pd-primary pd-start" asChild>
            <Link to="/login">开始</Link>
          </Button>
          <p className="pd-muted">排班有序，交接清楚，工资明白</p>
        </section>
        <section className="pd-capabilities">
          <div className="pd-capabilities-heading">
            <h2>门店日常，三件事更清楚。</h2>
            <p>从上班到交接，再到工资查看，让团队协作更顺畅。</p>
          </div>
          <div className="pd-capability-grid">
            {capabilities.map((item) => (
              <article key={item.title}>
                <div className="pd-capability-art">
                  <img
                    src={`${import.meta.env.BASE_URL}assets/login/${item.image}`}
                    alt={`${item.title.slice(4)}概念示意图`}
                    width={1280}
                    height={960}
                  />
                </div>
                <h3>{item.title}</h3>
                <p>
                  {item.lines[0]}
                  <br />
                  {item.lines[1]}
                </p>
              </article>
            ))}
          </div>
        </section>
      </main>
      <footer className="pd-landing-footer">
        <span className="pd-brand">PayDesk</span>
        <span>让门店协作更简单</span>
        <span>© 2026 PayDesk</span>
      </footer>
    </div>
  );
}
