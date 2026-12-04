import { useState } from "react";
import { History } from "lucide-react";
import { useEntries, useField, type FieldStatus } from "@/hooks/useEntries";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";

type Props = {
  field: string;
  label: string;
  hint?: string;
  placeholder?: string;
  required?: boolean;
  multiline?: boolean;
  rows?: number;
  className?: string;
};

const STATUS_TEXT: Partial<Record<FieldStatus, { text: string; bad?: boolean }>> = {
  saving: { text: "저장 중..." },
  saved: { text: "저장했어요" },
  error: { text: "저장 못 했어요. 인터넷 연결을 확인하고 다시 써 볼까요?", bad: true },
  kicked: { text: "다른 기기에서 같은 이름으로 들어와서 저장 못 했어요. 새로고침 후 다시 들어가 주세요.", bad: true },
  closed: { text: "이 단계가 닫혀서 저장 못 했어요.", bad: true },
};

/** 칸 단위 자동 저장 입력칸. "○○ 쓰는 중", 저장 상태, 충돌 고르기, 이전 글 되돌리기. */
export function AutoField({ field, label, hint, placeholder, required, multiline = true, rows = 3, className }: Props) {
  const f = useField(field);
  const [showHistory, setShowHistory] = useState(false);
  const id = `f-${field}`;
  const st = STATUS_TEXT[f.status];
  return (
    <div className={cn("space-y-1.5", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Label htmlFor={id}>
          {label}
          {required && <span className="ml-1 text-destructive">*</span>}
        </Label>
        <span className="flex items-center gap-2 text-xs text-muted-foreground">
          <span aria-live="polite">
            {f.others.length > 0 && <span className="mr-2 font-semibold text-accent">{f.others.join(", ")} 쓰는 중</span>}
            {st && <span className={cn(st.bad && "text-destructive")}>{st.text}</span>}
          </span>
          <button type="button" className="inline-flex items-center gap-1 underline-offset-2 hover:underline" onClick={() => setShowHistory((v) => !v)}>
            <History className="h-3 w-3" /> 이전 글
          </button>
        </span>
      </div>
      {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
      {multiline ? (
        <Textarea
          id={id}
          rows={rows}
          value={f.value}
          placeholder={placeholder}
          onChange={(e) => f.onChange(e.target.value)}
          onFocus={f.onFocus}
          onBlur={f.onBlur}
          className={cn(f.others.length > 0 && "border-accent", f.conflict && "border-destructive")}
        />
      ) : (
        <Input
          id={id}
          value={f.value}
          placeholder={placeholder}
          onChange={(e) => f.onChange(e.target.value)}
          onFocus={f.onFocus}
          onBlur={f.onBlur}
          className={cn(f.others.length > 0 && "border-accent", f.conflict && "border-destructive")}
        />
      )}
      {f.conflict && (
        <div role="alert" className="space-y-3 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm">
          <p className="font-semibold">{f.conflict.by}님이 이 칸을 먼저 저장했어요. 어떻게 할까요?</p>
          <div className="grid gap-2 md:grid-cols-2">
            <div className="rounded border bg-background p-2">
              <div className="mb-1 text-xs font-semibold text-muted-foreground">{f.conflict.by}님 글</div>
              <p className="whitespace-pre-wrap">{f.conflict.theirs || "(비어 있음)"}</p>
            </div>
            <div className="rounded border bg-background p-2">
              <div className="mb-1 text-xs font-semibold text-muted-foreground">내 글 (위 칸에서 계속 고칠 수 있어요)</div>
              <p className="whitespace-pre-wrap">{f.conflict.mine || "(비어 있음)"}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => f.resolve("both")}>
              둘 다 이어 붙이기
            </Button>
            <Button size="sm" variant="outline" onClick={() => f.resolve("mine")}>
              내 글로 바꾸기
            </Button>
            <Button size="sm" variant="outline" onClick={() => f.resolve("theirs")}>
              {f.conflict.by}님 글 그대로 두기
            </Button>
          </div>
        </div>
      )}
      {showHistory && <VersionList field={field} onPick={(t) => (f.restore(t), setShowHistory(false))} disabled={!!f.conflict} />}
    </div>
  );
}

type Version = { id: string; body: string; saved_by: string | null; saved_at: string; kind: string };

/** 이 칸의 이전 글 (덮어써진 글, 충돌로 저장 못 한 글) */
function VersionList({ field, onPick, disabled }: { field: string; onPick: (text: string) => void; disabled: boolean }) {
  const { stage, teamId, memberName } = useEntries();
  const [rows, setRows] = useState<Version[] | null>(null);
  const [loadedFor, setLoadedFor] = useState("");
  const key = `${teamId}:${stage}:${field}`;
  if (teamId && loadedFor !== key) {
    setLoadedFor(key);
    supabase
      .from("entry_versions")
      .select("id, body, saved_by, saved_at, kind")
      .eq("team_id", teamId)
      .eq("stage", stage)
      .eq("field_key", field)
      .order("saved_at", { ascending: false })
      .limit(20)
      .then(({ data }) => setRows((data ?? []) as Version[]));
  }
  return (
    <div className="space-y-2 rounded-md border bg-muted/40 p-3 text-sm">
      <div className="text-xs text-muted-foreground">팀원이 덮어쓴 글, 동시에 써서 저장 못 한 글, 1분 넘게 지나 바뀐 글이 여기 남아요 (최근 20개).</div>
      {rows == null && <div className="text-muted-foreground">불러오는 중...</div>}
      {rows?.length === 0 && <div className="text-muted-foreground">아직 이전 글이 없어요.</div>}
      {rows?.map((r) => (
        <div key={r.id} className="flex items-start justify-between gap-3 rounded border bg-background p-2">
          <div className="min-w-0">
            <div className="text-xs text-muted-foreground">
              {memberName(r.saved_by)} · {new Date(r.saved_at).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" })}
              {r.kind === "conflict" && " · 동시에 써서 저장 못 한 글"}
            </div>
            <p className="line-clamp-3 whitespace-pre-wrap">{r.body}</p>
          </div>
          <Button size="sm" variant="outline" disabled={disabled} onClick={() => onPick(r.body)}>
            되돌리기
          </Button>
        </div>
      ))}
    </div>
  );
}
