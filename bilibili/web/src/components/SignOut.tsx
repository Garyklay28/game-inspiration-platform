"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { browserSupabase } from "@/lib/supabase/client";

export function SignOut() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      className="acct__out"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await browserSupabase()?.auth.signOut();
        router.replace("/");
        router.refresh();
      }}
    >
      LOG OUT
    </button>
  );
}
