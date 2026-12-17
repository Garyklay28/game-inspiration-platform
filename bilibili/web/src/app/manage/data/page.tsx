import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import type { ReactNode } from "react";
import { ManageLogin } from "@/components/Manage";
import { ManageTabs } from "@/components/ManageTabs";
import { T } from "@/components/T";
import { manageRole } from "@/lib/manage-admin";
import { CSV_KINDS, type CsvKind, manageStats, type ManageStats, manageSurvey } from "@/lib/manage-data";
import { MANAGE_COOKIE } from "@/lib/site-texts";
import { LIKERT, OPEN, type SurveyStats } from "@/lib/survey";
import { hasSupabase } from "@/lib/supabase/env";

// 2026-12-15: 사용자 테스트·수익화 검증용 숫자와 CSV (교수님 과제). 관리 비밀번호로만 본다
export const metadata: Metadata = {
  title: "DATA | CUTSCENE BILIBILI",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

/** 원가를 위안으로 볼 때 쓰는 환율. 2026-12-14 중간 환율 약 6.69 (Xe·Wise) 를 6.7 로 둔다 */
const USD_CNY = 6.7;
/** 목표 이익률. 가격은 012_internal_and_prices.sql 에서 이 값 이상이 되게 정했다. 원가가 바뀌어 밑돌면 표에 빨갛게 보인다 */
const TARGET = 0.65;

const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");
const mins = (x: number | null) => (x === null ? "—" : `${x}′`);
const usd = (x: number | null) => (x === null ? "—" : `$${x}`);
const cny = (x: number | null) => (x === null ? "—" : `¥${(x * USD_CNY).toFixed(2)}`);

function Tile({ big, label, sub }: { big: ReactNode; label: ReactNode; sub?: ReactNode }) {
  return (
    <div className="mtile">
      <b>{big}</b>
      <span>{label}</span>
      {sub && <small>{sub}</small>}
    </div>
  );
}

const USE = {
  as_is: { zh: "直接用", ko: "그대로 사용" },
  edited: { zh: "改了再用", ko: "수정해서 사용" },
  no: { zh: "不会用", ko: "사용 안 함" },
} as const;

/** 의견 한 묶음 (기획안 또는 영상): 평균 점수와 「쓸 건가」 나눔 */
function Votes({ name, c }: { name: { zh: string; ko: string }; c: ManageStats["voc"]["plan"] }) {
  const would = c.as_is + c.edited;
  return (
    <>
      <Tile big={c.n ? `${c.avg}/5` : "—"} label={<T zh={`${name.zh}满意度（平均）`} ko={`${name.ko} 만족도 (평균)`} />} sub={<T zh={`共 ${c.n} 条评价`} ko={`평가 ${c.n}개`} />} />
      <Tile
        big={pct(would, c.n)}
        label={<T zh={`${name.zh}会用的比例`} ko={`${name.ko}을 쓰겠다는 비율`} />}
        sub={
          <T
            zh={`直接用 ${c.as_is} · 改了再用 ${c.edited} · 不会用 ${c.no}`}
            ko={`그대로 ${c.as_is} · 고쳐서 ${c.edited} · 안 씀 ${c.no}`}
          />
        }
      />
    </>
  );
}

const CSV_NAMES: Record<CsvKind, { zh: string; ko: string; note: { zh: string; ko: string } }> = {
  jobs: { zh: "生成记录（策划案）", ko: "생성 기록 (기획안)", note: { zh: "每份一行：状态、各段耗时、Claude 费用、扣的积分、评价", ko: "한 건에 한 줄: 상태, 걸린 시간, Claude 비용, 쓴 크레딧, 평가" } },
  films: { zh: "成片记录", ko: "영상 기록", note: { zh: "每条一行：声音、音乐、耗时、费用、片长、评价", ko: "한 편에 한 줄: 목소리, 음악, 걸린 시간, 비용, 길이, 평가" } },
  credits: { zh: "积分流水", ko: "크레딧 내역", note: { zh: "注册赠送、扣除、退回、会员到账", ko: "가입 선물, 차감, 환불, 멤버십 지급" } },
  payments: { zh: "模拟支付", ko: "가상 결제", note: { zh: "订单号 VIRTUAL-…、档位、金额、方式、结果", ko: "주문 번호 VIRTUAL-…, 등급, 금액, 수단, 결과" } },
  feedback: { zh: "用户评价", ko: "사용자 평가", note: { zh: "满意度、会不会用、一句话意见", ko: "만족도, 쓸 건지, 한 줄 의견" } },
  views: { zh: "会员页访问", ko: "멤버십 페이지 방문", note: { zh: "谁在哪天看过会员页（每人每天一行）", ko: "누가 어느 날 멤버십 페이지를 봤는지 (한 사람 하루 한 줄)" } },
  survey: { zh: "用户问卷", ko: "사용자 설문", note: { zh: "/survey 的每份回答：经验、游戏、7 道评分、推荐分、三道开放题", ko: "/survey 응답 한 건에 한 줄: 경험, 게임, 점수 7개, 추천 점수, 주관식 3개" } },
};

const OPEN_LABEL: Record<string, { zh: string; ko: string }> = { good: { zh: "好用", ko: "좋음" }, bad: { zh: "不便", ko: "불편" }, wish: { zh: "希望", ko: "바람" } };

/** /survey 설문 (018_survey.sql). 결과 아래 세 가지 평가와 따로 센다 */
function Survey({ v, all }: { v: SurveyStats | null; all: boolean }) {
  return (
    <section className="mdata__sec">
      <h2 className="title">
        <T zh="用户问卷（/survey）" ko="사용자 설문 (/survey)" />
      </h2>
      {!v ? (
        <p className="note">
          <T zh="读不到问卷结果。数据库里可能还没有加问卷功能（018_survey.sql）。" ko="설문 결과를 읽지 못했습니다. DB에 설문 기능(018_survey.sql)이 아직 없을 수 있습니다." />
        </p>
      ) : (
        <>
          <div className="mdata__tiles">
            <Tile
              big={v.n}
              label={<T zh="回答份数" ko="응답 수" />}
              sub={
                <T
                  zh={`登录 ${v.signed} · 未登录 ${v.anon} · 韩文 ${v.ko}${!all && v.hidden ? ` · 测试账号的 ${v.hidden} 份没算` : ""}`}
                  ko={`로그인 ${v.signed} · 비로그인 ${v.anon} · 한국어 ${v.ko}${!all && v.hidden ? ` · 테스트 계정 ${v.hidden}건 제외` : ""}`}
                />
              }
            />
            <Tile
              big={v.nps.score === null ? "—" : v.nps.score > 0 ? `+${v.nps.score}` : v.nps.score}
              label={<T zh="推荐度（NPS，−100 到 100）" ko="추천 지수 (NPS, −100~100)" />}
              sub={
                <T
                  zh={`${v.nps.n} 人打分 · 推荐（9–10）${v.nps.pro} · 不推荐（0–6）${v.nps.det}`}
                  ko={`${v.nps.n}명 응답 · 추천(9–10) ${v.nps.pro} · 비추천(0–6) ${v.nps.det}`}
                />
              }
            />
            <Tile
              big={`${v.experience.none} / ${v.experience.sometimes} / ${v.experience.regular}`}
              label={<T zh="没发过 / 偶尔发 / 经常发" ko="없음 / 가끔 / 자주" />}
              sub={<T zh={`发 B站游戏视频的经验 · 没选 ${v.experience.blank}`} ko={`빌리빌리 게임 영상 경험 · 무응답 ${v.experience.blank}`} />}
            />
            {LIKERT.map((q) => {
              const it = v.items.find((x) => x.id === q.id);
              return (
                <Tile
                  key={q.id}
                  big={it?.avg != null ? `${Number(it.avg)}/5` : "—"}
                  label={<T zh={`${q.short.zh}（平均）`} ko={`${q.short.ko} (평균)`} />}
                  sub={<T zh={`${it?.n ?? 0} 人回答 · ${q.zh}`} ko={`${it?.n ?? 0}명 응답 · ${q.ko}`} />}
                />
              );
            })}
          </div>
          {v.said.length > 0 && (
            <ul className="msaid">
              {v.said.map((x, i) => (
                <li key={i}>
                  <small>
                    {new Date(x.at).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })}
                    {" · "}
                    {x.who ?? <T zh="未登录" ko="비로그인" />}
                    {x.game && ` · ${x.game}`}
                    {x.nps !== null && ` · NPS ${x.nps}`}
                    {x.lang === "ko" && " · KO"}
                  </small>
                  <span className="msaid__open">
                    {OPEN.filter((o) => x[o.id]).map((o) => (
                      <span key={o.id}>
                        <em>
                          <T {...OPEN_LABEL[o.id]} />
                        </em>
                        “{x[o.id]}”
                      </span>
                    ))}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

function Room({ s, all, sv }: { s: ManageStats; all: boolean; sv: SurveyStats | null }) {
  const p = s.plans;
  const f = s.films;
  const pay = s.pay;
  const per = (s.pricing.plan ?? 10) + (s.pricing.storyboard ?? 5) + (s.pricing.film ?? 10); // 영상 1건에 드는 크레딧
  const unit = p.cost_median !== null && f.cost_median !== null ? p.cost_median + f.cost_median : null; // 영상 1건 원가 (달러)
  const fEnded = f.done + f.failed;

  return (
    <div className="mdata">
      <div className="mdata__bar">
        <p>
          {all ? (
            <T zh="下面的数字包含测试和内部账号。" ko="아래 숫자에는 테스트·내부 계정도 들어 있습니다." />
          ) : (
            <T
              zh={`下面的数字不含 ${s.test_users} 个测试或内部账号（邮箱以 .test 结尾，或者标记成内部的我们自己的账号）。时间都是北京时间。`}
              ko={`아래 숫자에는 테스트·내부 계정 ${s.test_users}개(이메일이 .test로 끝나거나, 내부로 표시한 우리 계정)가 빠져 있습니다. 시간은 모두 베이징 시간입니다.`}
            />
          )}
        </p>
        <Link className="mbtn" href={all ? "/manage/data" : "/manage/data?all=1"}>
          {all ? <T zh="只看真实用户" ko="실제 사용자만 보기" /> : <T zh="包含测试和内部账号" ko="테스트·내부 계정도 보기" />}
        </Link>
      </div>

      <section className="mdata__sec">
        <h2 className="title">
          <T zh="生成：完成率和耗时" ko="생성: 완료율과 걸린 시간" />
        </h2>
        <div className="mdata__tiles">
          <Tile big={s.users} label={<T zh="注册用户" ko="가입한 사람" />} sub={<T zh={`其中 ${s.makers} 人生成过策划案`} ko={`그중 ${s.makers}명이 기획안을 만듦`} />} />
          <Tile
            big={pct(p.written, p.ended)}
            label={<T zh="策划案写成率" ko="기획안 작성률" />}
            sub={<T zh={`已结束的 ${p.ended} 份里写成 ${p.written} 份 · 没写成 ${p.ended - p.written}`} ko={`끝난 ${p.ended}건 중 ${p.written}건 작성 · 못 씀 ${p.ended - p.written}`} />}
          />
          <Tile
            big={pct(p.done, p.ended)}
            label={<T zh="走完到分镜" ko="콘티까지 완료" />}
            sub={
              <T
                zh={`${p.done}/${p.ended} 份 · 放弃 ${p.stopped} · 还没决定 ${p.awaiting} · 失败 ${p.failed}`}
                ko={`${p.done}/${p.ended}건 · 포기 ${p.stopped} · 결정 전 ${p.awaiting} · 실패 ${p.failed}`}
              />
            }
          />
          <Tile big={mins(p.plan_min_median)} label={<T zh="提交 → 策划案写好（中位数）" ko="요청 → 기획안 완성 (중앙값)" />} sub={<T zh={`平均 ${p.plan_min_avg ?? "—"} 分钟，含排队`} ko={`평균 ${p.plan_min_avg ?? "—"}분, 대기 포함`} />} />
          <Tile big={mins(p.board_min_median)} label={<T zh="批准 → 分镜写好（中位数）" ko="승인 → 콘티 완성 (중앙값)" />} />
          <Tile
            big={pct(f.done, fEnded)}
            label={<T zh="自动成片成功率" ko="자동 영상 성공률" />}
            sub={<T zh={`${f.done}/${fEnded} 条 · 来自 ${f.plans} 份策划案`} ko={`${f.done}/${fEnded}편 · 기획안 ${f.plans}건에서`} />}
          />
          <Tile big={mins(f.min_median)} label={<T zh="下单 → 成片（中位数）" ko="요청 → 영상 완성 (중앙값)" />} sub={<T zh={`平均 ${f.min_avg ?? "—"} 分钟，含排队`} ko={`평균 ${f.min_avg ?? "—"}분, 대기 포함`} />} />
          {(p.live > 0 || f.live > 0) && (
            <Tile big={p.live + f.live} label={<T zh="正在做" ko="만드는 중" />} sub={<T zh="还没结束，不算进上面的比例" ko="아직 끝나지 않아 위 비율에 넣지 않음" />} />
          )}
        </div>
      </section>

      <section className="mdata__sec">
        <h2 className="title">
          <T zh="成本和售价" ko="원가와 판매가" />
        </h2>
        <p className="note">
          <T
            zh={`成本 = 网站记录下来的 Claude 实际费用；配音、剪辑在自己的电脑上做，不另算。汇率按 1 美元 ≈ ${USD_CNY} 元（2026-12-14 中间价约 6.69）。目标毛利率 ${TARGET * 100}%，低于的会标红。一条完整视频 = 策划案 ${s.pricing.plan} + 分镜 ${s.pricing.storyboard} + 成片 ${s.pricing.film} = ${per} 积分。`}
            ko={`원가 = 사이트에 기록된 실제 Claude 비용입니다. 목소리·편집은 우리 컴퓨터에서 처리해 따로 비용이 들지 않습니다. 환율은 1달러 ≈ ${USD_CNY}위안(2026-12-14 중간 환율 약 6.69)입니다. 목표 이익률은 ${TARGET * 100}%이고, 밑돌면 빨갛게 표시합니다. 영상 1건 = 기획안 ${s.pricing.plan} + 콘티 ${s.pricing.storyboard} + 영상 ${s.pricing.film} = ${per} 크레딧.`}
          />
        </p>
        <div className="mdata__tiles">
          <Tile big={cny(p.cost_median)} label={<T zh="每份策划案（含分镜）成本，中位数" ko="기획안 1건(콘티 포함) 원가, 중앙값" />} sub={<T zh={`${usd(p.cost_median)} · 平均 ${usd(p.cost_avg)} · 共 ${p.done} 份`} ko={`${usd(p.cost_median)} · 평균 ${usd(p.cost_avg)} · ${p.done}건`} />} />
          <Tile big={cny(f.cost_median)} label={<T zh="每条成片成本，中位数" ko="영상 1편 원가, 중앙값" />} sub={<T zh={`${usd(f.cost_median)} · 平均 ${usd(f.cost_avg)} · 共 ${f.done} 条`} ko={`${usd(f.cost_median)} · 평균 ${usd(f.cost_avg)} · ${f.done}편`} />} />
          <Tile big={cny(unit)} label={<T zh="一条完整视频的成本" ko="영상 1건 전체 원가" />} sub={<T zh="上面两项相加" ko="위 두 칸의 합" />} />
          <Tile big={usd(Math.round((p.cost_all + f.cost_all) * 100) / 100)} label={<T zh="累计 Claude 费用" ko="지금까지 쓴 Claude 비용" />} sub={<T zh="包括失败和放弃的" ko="실패·포기한 것도 포함" />} />
        </div>
        <div className="mtable-wrap">
          <table className="mtable">
            <thead>
              <tr>
                <th><T zh="档位" ko="등급" /></th>
                <th><T zh="价格 / 30 天" ko="가격 / 30일" /></th>
                <th><T zh="积分" ko="크레딧" /></th>
                <th><T zh="约几条视频" ko="영상 약" /></th>
                <th><T zh="每条售价" ko="1건 판매가" /></th>
                <th><T zh="每条成本" ko="1건 원가" /></th>
                <th><T zh="每条毛利" ko="1건 이익" /></th>
                <th><T zh="毛利率" ko="이익률" /></th>
              </tr>
            </thead>
            <tbody>
              {pay.by_plan.map((m) => {
                const videos = m.credits / per;
                const sell = m.price / videos;
                const cost = unit === null ? null : unit * USD_CNY;
                const margin = cost === null ? null : (sell - cost) / sell;
                return (
                  <tr key={m.id} className={margin !== null && margin < TARGET ? "low" : undefined}>
                    <td><T zh={m.zh} ko={m.ko} /></td>
                    <td>¥{m.price}</td>
                    <td>{m.credits}</td>
                    <td>{Math.floor(videos)}</td>
                    <td>¥{sell.toFixed(2)}</td>
                    <td>{cost === null ? "—" : `¥${cost.toFixed(2)}`}</td>
                    <td>{cost === null ? "—" : `¥${(sell - cost).toFixed(2)}`}</td>
                    <td>{margin === null ? "—" : `${(margin * 100).toFixed(1)}%`}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mdata__sec">
        <h2 className="title">
          <T zh="会员和模拟支付" ko="멤버십과 가상 결제" />
        </h2>
        <div className="mdata__tiles">
          <Tile big={pay.viewers} label={<T zh="看过会员页的人" ko="멤버십 페이지를 본 사람" />} />
          <Tile big={pay.orderers} label={<T zh="下过单的人" ko="주문한 사람" />} sub={<T zh={`占看过的 ${pct(pay.orderers, pay.viewers)}`} ko={`본 사람의 ${pct(pay.orderers, pay.viewers)}`} />} />
          <Tile big={pay.payers} label={<T zh="付了款的人（模拟）" ko="결제한 사람 (가상)" />} sub={<T zh={`占看过的 ${pct(pay.payers, pay.viewers)} · 占下单的 ${pct(pay.payers, pay.orderers)}`} ko={`본 사람의 ${pct(pay.payers, pay.viewers)} · 주문한 사람의 ${pct(pay.payers, pay.orderers)}`} />} />
          <Tile big={`¥${pay.revenue}`} label={<T zh="模拟收入" ko="가상 매출" />} sub={<T zh={`成功 ${pay.paid} 单（升级 ${pay.upgrades ?? 0}）· 取消 ${pay.cancelled} · 过期 ${pay.expired}`} ko={`성공 ${pay.paid}건 (업그레이드 ${pay.upgrades ?? 0}) · 취소 ${pay.cancelled} · 만료 ${pay.expired}`} />} />
          <Tile
            big={pay.by_plan.map((m) => m.paid).join(" / ")}
            label={<T zh={pay.by_plan.map((m) => m.zh).join(" / ")} ko={pay.by_plan.map((m) => m.ko).join(" / ")} />}
            sub={<T zh={`各档成功单数 · 支付宝 ${pay.alipay} · 微信 ${pay.wechat}`} ko={`등급별 성공 건수 · 알리페이 ${pay.alipay} · 위챗 ${pay.wechat}`} />}
          />
        </div>
      </section>

      <section className="mdata__sec">
        <h2 className="title">
          <T zh="用户评价（VoC）" ko="사용자 평가 (VoC)" />
        </h2>
        <div className="mdata__tiles">
          <Votes name={{ zh: "策划案", ko: "기획안" }} c={s.voc.plan} />
          <Votes name={{ zh: "成片", ko: "영상" }} c={s.voc.film} />
        </div>
        {s.voc.said.length > 0 && (
          <ul className="msaid">
            {s.voc.said.map((v, i) => (
              <li key={i}>
                <small>
                  {new Date(v.at).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })}
                  {" · "}
                  {v.film ? <T zh="成片" ko="영상" /> : <T zh="策划案" ko="기획안" />}
                  {` · ${v.rating}/5 · `}
                  <T {...(USE[v.use as keyof typeof USE] ?? { zh: v.use, ko: v.use })} />
                </small>
                <span>“{v.comment}”</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Survey v={sv} all={all} />

      <section className="mdata__sec">
        <h2 className="title">
          <T zh="下载 CSV" ko="CSV 다운로드" />
        </h2>
        <p className="note">
          <T
            zh="CSV 里有所有账号，test 列是 1 的是测试或内部账号。用户只写编号（U001、U002……，按注册先后），不含邮箱。时间是北京时间，用 Excel 打开中文不会乱码。"
            ko="CSV에는 모든 계정이 들어 있고, test 칸이 1이면 테스트·내부 계정입니다. 사람은 번호(U001 …, 가입 순서)로만 적고 이메일은 넣지 않습니다. 시간은 베이징 시간이며, 엑셀로 열어도 글자가 깨지지 않습니다."
          />
        </p>
        <ul className="mcsv">
          {(Object.keys(CSV_KINDS) as CsvKind[]).map((k) => (
            <li key={k}>
              <div>
                <b><T zh={CSV_NAMES[k].zh} ko={CSV_NAMES[k].ko} /></b>
                <small><T {...CSV_NAMES[k].note} /></small>
              </div>
              <a className="mbtn" href={`/api/manage/export?kind=${k}`} download>
                <T zh="下载" ko="다운로드" /> {k}.csv
              </a>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export default async function ManageDataPage({ searchParams }: { searchParams: Promise<{ all?: string }> }) {
  const all = (await searchParams).all === "1";
  const tok = (await cookies()).get(MANAGE_COOKIE)?.value;
  const [s, role, sv] = hasSupabase ? await Promise.all([manageStats(tok, all), manageRole(tok), manageSurvey(tok, all)]) : (["failed", null, null] as const);
  return (
    <main className="page manage">
      <header className="page-head">
        <p className="page-head__kicker">
          <T zh="管理" ko="관리" />
        </p>
        <h1 className="page-head__title">DATA</h1>
        <p className="page-head__meta">
          <T
            zh="用户测试和变现验证要看的数据：完成率、耗时、成本、模拟支付、用户评价和问卷，也可以下载 CSV。"
            ko="사용자 테스트와 수익화 검증에 쓰는 숫자입니다: 완료율, 걸린 시간, 원가, 가상 결제, 사용자 평가, 설문. CSV로도 받을 수 있습니다."
          />
        </p>
      </header>
      {s === "signed_out" || (s !== "failed" && !role) ? (
        <ManageLogin />
      ) : s === "failed" ? (
        <p className="note">
          <T zh="读不到数据。数据库里可能还没有加数据功能（011_manage_data.sql）。" ko="데이터를 읽지 못했습니다. DB에 데이터 기능(011_manage_data.sql)이 아직 없을 수 있습니다." />
        </p>
      ) : (
        <>
          <ManageTabs on="data" role={role ?? "viewer"} />
          <Room s={s} all={all} sv={sv} />
        </>
      )}
    </main>
  );
}
