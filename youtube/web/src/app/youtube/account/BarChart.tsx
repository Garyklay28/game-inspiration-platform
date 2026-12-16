"use client";

import { useState } from "react";
import { T } from "@/components/T";

// 하루 단위 막대 차트 하나(계열 1개). 막대는 가늘게, 위쪽만 둥글게, 바닥선에서 자란다.
// 계열이 하나라 범례는 없고 제목이 무엇을 그렸는지 말한다. 막대에 올리면 값이 보이고,
// 같은 값은 아래 "표로 보기"에도 있다.
const BAR = "#e8742a"; // 브랜드 주황을 어두운 바탕용으로 한 단계 낮춘 값(검사 통과)

export default function BarChart({
  title,
  titleEn,
  unit,
  unitEn,
  data,
}: {
  title: string;
  titleEn: string;
  unit: string;
  unitEn: string;
  data: { day: string; value: number }[];
}) {
  const [hover, setHover] = useState<number | null>(null);
  // 카드가 좁아서 그림 좌표도 좁게 잡는다(글자가 작아지지 않게).
  const W = 300;
  const H = 150;
  const padL = 36;
  const padB = 20;
  const padT = 14;
  const max = Math.max(...data.map((d) => d.value), 1);
  // 눈금 위쪽 끝을 깔끔한 수로 올린다.
  const mag = Math.pow(10, Math.floor(Math.log10(max)));
  const top = Math.ceil(max / mag) * mag;
  const slot = (W - padL - 8) / data.length;
  const bw = Math.min(24, slot - 2);
  const y = (v: number) => padT + (H - padT - padB) * (1 - v / top);
  const fmt = (v: number) => (top >= 10000 ? `${Math.round(v / 1000)}K` : v.toLocaleString());
  const total = data.reduce((s, d) => s + d.value, 0);

  return (
    <figure className="chart">
      <figcaption className="flex items-baseline justify-between mb-2">
        <span className="text-sm font-semibold">
          <T ko={title} en={titleEn} />
        </span>
        <span className="text-xs text-dim">
          <T ko={`최근 ${data.length}일 합계 ${total.toLocaleString()}${unit}`} en={`Last ${data.length} days: ${total.toLocaleString()}${unitEn}`} />
        </span>
      </figcaption>
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label={`${title}, 최근 ${data.length}일`}>
          {[0, 0.5, 1].map((f) => (
            <g key={f}>
              <line x1={padL} x2={W} y1={y(top * f)} y2={y(top * f)} stroke="rgba(242,237,230,0.12)" strokeWidth={1} />
              <text x={padL - 6} y={y(top * f) + 3} textAnchor="end" fontSize={10} fill="rgba(242,237,230,0.72)">
                {fmt(top * f)}
              </text>
            </g>
          ))}
          {data.map((d, i) => {
            const x = padL + slot * i + (slot - bw) / 2;
            const h = Math.max(y(0) - y(d.value), d.value > 0 ? 2 : 0);
            const r = Math.min(4, h);
            return (
              <g key={d.day} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
                {/* 막대보다 넓은 투명 영역으로 올리기 쉽게 한다 */}
                <rect x={padL + slot * i} y={padT} width={slot} height={H - padT - padB} fill="transparent" />
                {d.value > 0 && (
                  <path
                    d={`M${x},${y(0)} V${y(0) - h + r} Q${x},${y(0) - h} ${x + r},${y(0) - h} H${x + bw - r} Q${x + bw},${y(0) - h} ${x + bw},${y(0) - h + r} V${y(0)} Z`}
                    fill={BAR}
                    opacity={hover === null || hover === i ? 1 : 0.55}
                  />
                )}
                {(i === 0 || i === data.length - 1 || i === Math.floor(data.length / 2)) && (
                  <text x={padL + slot * i + slot / 2} y={H - 6} textAnchor="middle" fontSize={10} fill="rgba(242,237,230,0.72)">
                    {d.day.slice(5).replace("-", "/")}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
        {hover !== null && (
          <div
            className="absolute -top-1 rounded-md px-2 py-1 text-[.7rem] bg-background border border-line pointer-events-none whitespace-nowrap"
            style={{ left: `${((padL + slot * hover + slot / 2) / W) * 100}%`, transform: "translateX(-50%)" }}
          >
            {data[hover].day.slice(5).replace("-", "/")} · <T ko={`${data[hover].value.toLocaleString()}${unit}`} en={`${data[hover].value.toLocaleString()}${unitEn}`} />
          </div>
        )}
      </div>
      <details className="mt-2 text-xs text-dim">
        <summary className="cursor-pointer">
          <T ko="표로 보기" en="View as table" />
        </summary>
        <table className="mt-1 w-full">
          <tbody>
            {data.filter((d) => d.value > 0).map((d) => (
              <tr key={d.day}>
                <td className="py-0.5">{d.day}</td>
                <td className="py-0.5 text-right tabular-nums">
                  <T ko={`${d.value.toLocaleString()}${unit}`} en={`${d.value.toLocaleString()}${unitEn}`} />
                </td>
              </tr>
            ))}
            {total === 0 && (
              <tr>
                <td className="py-0.5">
                  <T ko={`최근 ${data.length}일 동안 기록이 없습니다.`} en={`Nothing in the last ${data.length} days.`} />
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
