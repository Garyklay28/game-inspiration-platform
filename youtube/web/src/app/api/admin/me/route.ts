import { NextResponse } from "next/server";

// 12/20: 로그인한 관리자인지 브라우저가 물어보는 주소. 로그인하지 않았으면 proxy.ts 가 401 로 막는다.
export async function GET() {
  return NextResponse.json({ admin: true });
}
