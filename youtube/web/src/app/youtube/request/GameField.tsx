"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { T } from "@/components/T";
import {
  CATALOG,
  KIND_LABEL,
  gameLabel,
  type GameKind,
} from "@/lib/game-catalog";

// 12/17: 게임을 검색해서 고른다. 글자를 치면 우리 목록(온라인·콘솔·모바일·로블록스·스팀 인기작)에서 바로 찾고,
// 스팀과 로블록스는 목록에 없는 게임도 각 서비스 검색에서 찾아 온다. 아무것도 맞지 않으면 친 이름 그대로 신청한다.
// 실제 제출값(name="game")은 고른 항목의 이름이고, 로블록스 안의 게임은 뒤에 "· 로블록스"가 붙는다.
type Option = { label: string; kind: GameKind; sub?: string };
const norm = (t: string) => t.toLowerCase().replace(/\s+/g, "");
const KINDS: GameKind[] = ["roblox", "online", "console", "steam", "mobile"];

export default function GameField() {
  const [text, setText] = useState("");
  const [picked, setPicked] = useState("");
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<GameKind | "all">("all");
  const [remote, setRemote] = useState<Option[]>([]);
  const [searching, setSearching] = useState(false);
  const [cursor, setCursor] = useState(0);
  const box = useRef<HTMLDivElement>(null);

  const local = useMemo<Option[]>(() => {
    const q = norm(text);
    return CATALOG.filter(
      (g) =>
        (kind === "all" || g.kind === kind) &&
        (!q || norm(g.ko).includes(q) || norm(g.name).includes(q)),
    ).map((g) => ({
      label: gameLabel(g),
      kind: g.kind,
    }));
  }, [text, kind]);

  // 스팀·로블록스 검색(0.35초 쉬었다가). 우리 목록에 이미 있는 이름은 뺀다.
  useEffect(() => {
    const q = text.trim();
    if (q.length < 2 || q === picked) {
      const t = setTimeout(() => setRemote([]), 0);
      return () => clearTimeout(t);
    }
    let alive = true;
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/games/search?q=${encodeURIComponent(q)}`);
        const d = (await res.json()) as {
          steam: { name: string }[];
          roblox: { name: string; players: number }[];
        };
        if (!alive) return;
        setRemote([
          ...d.roblox.map((g) => ({
            label: `${g.name} · 로블록스`,
            kind: "roblox" as const,
            sub: g.players ? `지금 ${g.players.toLocaleString()}명` : undefined,
          })),
          ...d.steam.map((g) => ({ label: g.name, kind: "steam" as const })),
        ]);
      } catch {
        if (alive) setRemote([]);
      } finally {
        if (alive) setSearching(false);
      }
    }, 350);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [text, picked]);

  const options = useMemo(() => {
    const seen = new Set(local.map((o) => norm(o.label)));
    const extra = remote.filter(
      (o) => (kind === "all" || o.kind === kind) && !seen.has(norm(o.label)),
    );
    return [...local.slice(0, text ? 12 : 40), ...extra];
  }, [local, remote, kind, text]);

  const choose = (label: string) => {
    setPicked(label);
    setText(label);
    setOpen(false);
  };

  // 왼쪽 순위에서 게임을 누르면 여기로 들어온다.
  useEffect(() => {
    const onPick = (e: Event) => {
      const name = String((e as CustomEvent<string>).detail ?? "");
      const hit = name
        ? CATALOG.find((g) => name.endsWith(`(${g.name})`) || name === g.ko)
        : undefined;
      if (name) {
        const label = hit ? gameLabel(hit) : name;
        setPicked(label);
        setText(label);
        setOpen(false);
      } else {
        setPicked("");
        setText("");
        setKind("roblox"); // "로블록스"는 안의 게임을 골라야 해서 로블록스 목록을 펼친다
        setOpen(true);
      }
      document.getElementById("game-search")?.focus();
    };
    window.addEventListener("cutscene-pick-game", onPick);
    return () => window.removeEventListener("cutscene-pick-game", onPick);
  }, []);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node))
        setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  const value = picked || text.trim(); // 고르지 않고 이름만 쳐도 그 이름으로 신청된다

  return (
    <div className="field gamepick" ref={box}>
      <label className="field__label" htmlFor="game-search">
        <T ko="게임 (검색해서 고르기)" en="Game (search and pick)" />
      </label>
      <div className="gamepick__kinds">
        {(["all", ...KINDS] as const).map((k) => (
          <button
            key={k}
            type="button"
            className={kind === k ? "on" : ""}
            onClick={() => {
              setKind(k);
              setOpen(true);
            }}
          >
            {k === "all" ? (
              <T ko="전체" en="All" />
            ) : (
              <T ko={KIND_LABEL[k].ko} en={KIND_LABEL[k].en} />
            )}
          </button>
        ))}
      </div>
      <div className="gamepick__box">
        <input
          id="game-search"
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls="game-options"
          autoComplete="off"
          required
          value={text}
          placeholder="게임 이름을 입력하세요 · Type a game name"
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setText(e.target.value);
            setPicked("");
            setOpen(true);
            setCursor(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setOpen(true);
              setCursor((c) => Math.min(c + 1, options.length - 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setCursor((c) => Math.max(c - 1, 0));
            } else if (e.key === "Enter" && open && options[cursor]) {
              e.preventDefault();
              choose(options[cursor].label);
            } else if (e.key === "Escape") {
              setOpen(false);
            }
          }}
        />
        {open && (
          <ul
            id="game-options"
            role="listbox"
            className="gamepick__list"
            lang="ko"
          >
            {options.map((o, i) => (
              <li
                key={o.kind + o.label}
                role="option"
                aria-selected={i === cursor}
              >
                <button
                  type="button"
                  className={i === cursor ? "on" : ""}
                  onMouseEnter={() => setCursor(i)}
                  onClick={() => choose(o.label)}
                >
                  <span>{o.label.replace(" · 로블록스", "")}</span>
                  {o.sub && <small>{o.sub}</small>}
                  <em className={"k-" + o.kind}>{KIND_LABEL[o.kind].ko}</em>
                </button>
              </li>
            ))}
            {searching && (
              <li className="gamepick__note">
                <T
                  ko="스팀·로블록스에서 찾는 중…"
                  en="Searching Steam and Roblox…"
                />
              </li>
            )}
            {text.trim() &&
              !options.some((o) => norm(o.label) === norm(text)) && (
                <li>
                  <button type="button" onClick={() => choose(text.trim())}>
                    <span>
                      <T
                        ko={`"${text.trim()}" 그대로 신청`}
                        en={`Use "${text.trim()}" as typed`}
                      />
                    </span>
                    <em>
                      <T ko="직접 입력" en="Custom" />
                    </em>
                  </button>
                </li>
              )}
            {!text && options.length === 0 && (
              <li className="gamepick__note">
                <T ko="게임 이름을 입력하세요." en="Type a game name." />
              </li>
            )}
          </ul>
        )}
      </div>
      <p className="field__hint">
        {picked ? (
          <T ko={`선택: ${picked}`} en={`Selected: ${picked}`} />
        ) : (
          <T
            ko="온라인·콘솔·모바일 인기 게임은 목록에서, 스팀과 로블록스 게임은 이름으로 검색해 찾습니다. 없으면 친 이름 그대로 신청됩니다."
            en="Popular online, console and mobile games come from our list; Steam and Roblox games are searched by name. If nothing matches, what you typed is used."
          />
        )}
      </p>
      <input type="hidden" name="game" value={value} />
    </div>
  );
}
