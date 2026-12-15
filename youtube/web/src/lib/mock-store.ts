import fs from "node:fs";
import path from "node:path";

// Mock 데이터 전용 파일 저장소. 12/15 버그 수정: 이 빌드에서는 Route Handler(/api/*)와
// 페이지 서버 컴포넌트가 서로 다른 모듈 인스턴스로 번들링돼, mock-data.ts의 배열을
// 메모리에서만 공유하면 한쪽에서 쓴 값이 다른 쪽 읽기에 안 보이는 문제가 있었다
// (결제·신청 직후 Admin·고객 대시보드에 안 보임). 같은 컨테이너 안의 파일을
// 경유해 공유한다 — 실 서비스로 가면 Supabase가 이 역할을 대신하므로 db.ts의
// getServerSupabase() 분기가 있을 때는 이 파일을 건드리지 않는다.
const DIR = path.join(process.cwd(), ".mock-store");

function filePath(name: string): string {
  return path.join(DIR, `${name}.json`);
}

export function readStore<T>(name: string, seed: T): T {
  try {
    const p = filePath(name);
    if (!fs.existsSync(p)) {
      fs.mkdirSync(DIR, { recursive: true });
      fs.writeFileSync(p, JSON.stringify(seed), "utf-8");
      return seed;
    }
    return JSON.parse(fs.readFileSync(p, "utf-8")) as T;
  } catch {
    // 파일 I/O가 막힌 환경(읽기 전용 서버리스 등)이면 seed로 폴백한다 — 데모용
    // 최선 노력이라 실패해도 앱이 죽지 않게 한다.
    return seed;
  }
}

export function writeStore<T>(name: string, data: T): void {
  try {
    fs.mkdirSync(DIR, { recursive: true });
    fs.writeFileSync(filePath(name), JSON.stringify(data), "utf-8");
  } catch {
    // 위와 동일 — 쓰기 실패해도 무시(실 서비스는 Supabase를 쓴다).
  }
}
