import { useRef, useState } from "react";
import { ImagePlus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { publicUrl, run, supabase } from "@/lib/supabase";
import { useMe } from "@/hooks/useMe";
import { useTeamTable } from "@/hooks/useTeamTable";

export type ChartRow = { id: string; team_id: string; kind: "chart" | "sketch" | "capture"; storage_path: string; caption: string | null };

const BUCKET: Record<ChartRow["kind"], string> = { chart: "charts", sketch: "sketches", capture: "captures" };

export const imageUrl = (r: ChartRow) => publicUrl(BUCKET[r.kind], r.storage_path);

/** 그래프·스케치·캡처 이미지 올리기 (팀 폴더에 저장, 한 줄 설명) */
/** 만든 이미지(예: 간단 차트 PNG)를 팀 이미지로 저장 */
export async function saveTeamImage(teamId: string, kind: ChartRow["kind"], blob: Blob, caption: string) {
  const path = `${teamId}/${Date.now()}.png`;
  const { error } = await supabase.storage.from(BUCKET[kind]).upload(path, blob, { upsert: false, contentType: "image/png" });
  if (error) throw new Error("저장하지 못했어요. 다시 해 볼까요?");
  const { error: e2 } = await supabase.from("charts").insert({ team_id: teamId, kind, storage_path: path, caption });
  if (e2) throw new Error("저장하지 못했어요. 다시 해 볼까요?");
}

/** allowUpload=false면 올리기 버튼 없이 목록(설명 고치기·지우기)만 보여 준다 */
export function ImageUpload({ kind, max = 3, label, allowUpload = true }: { kind: ChartRow["kind"]; max?: number; label: string; allowUpload?: boolean }) {
  const { me } = useMe();
  const { rows, reload } = useTeamTable<ChartRow>("charts", me?.team.id ?? undefined, { filter: { kind } });
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const upload = async (file: File) => {
    if (!me) return;
    if (!file.type.startsWith("image/")) return toast.error("이미지 파일만 올릴 수 있어요.");
    if (file.size > 10 * 1024 * 1024) return toast.error("10MB보다 작은 이미지로 올려 주세요.");
    setBusy(true);
    const ext = file.name.split(".").pop() ?? "png";
    const path = `${me.team.id}/${Date.now()}.${ext}`;
    const { error } = await supabase.storage.from(BUCKET[kind]).upload(path, file, { upsert: false });
    if (error) {
      setBusy(false);
      return toast.error("올리지 못했어요. 다시 해 볼까요?");
    }
    await run(supabase.from("charts").insert({ team_id: me.team.id, kind, storage_path: path, caption: "" }), reload);
    setBusy(false);
  };

  const remove = async (r: ChartRow) => {
    await supabase.storage.from(BUCKET[kind]).remove([r.storage_path]);
    await run(supabase.from("charts").delete().eq("id", r.id), reload);
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="font-semibold">
          {label} <span className="text-sm text-muted-foreground">({rows.length}/{max})</span>
        </div>
        {allowUpload && (
          <Button size="sm" variant="outline" disabled={busy || rows.length >= max} onClick={() => input.current?.click()}>
            <ImagePlus /> {busy ? "올리는 중..." : "이미지 올리기"}
          </Button>
        )}
        <input
          ref={input}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) upload(f);
            e.target.value = "";
          }}
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map((r) => (
          <div key={r.id} className="space-y-2 rounded-md border p-2">
            <img src={imageUrl(r)} alt={r.caption ?? label} className="aspect-video w-full rounded object-contain bg-muted" />
            <div className="flex gap-2">
              <Input
                defaultValue={r.caption ?? ""}
                placeholder="한 줄 설명"
                onBlur={(e) => run(supabase.from("charts").update({ caption: e.target.value }).eq("id", r.id))}
              />
              <Button size="icon" variant="ghost" onClick={() => remove(r)} aria-label="지우기">
                <Trash2 />
              </Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
