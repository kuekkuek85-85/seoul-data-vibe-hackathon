import { useEffect, useRef, useState } from "react";
import { ClipboardPaste, ImagePlus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { publicUrl, run, supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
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
/** pasteable이면 화면 어디서든 Ctrl+V로 캡처 이미지를 바로 올린다 (한 화면에 하나만 켤 것) */
export function ImageUpload({
  kind,
  max = 3,
  label,
  allowUpload = true,
  pasteable = false,
}: {
  kind: ChartRow["kind"];
  max?: number;
  label: string;
  allowUpload?: boolean;
  pasteable?: boolean;
}) {
  const { me } = useMe();
  const { rows, reload } = useTeamTable<ChartRow>("charts", me?.team.id ?? undefined, { filter: { kind } });
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const [drag, setDrag] = useState(false);
  const countRef = useRef(rows.length);
  countRef.current = rows.length;

  const uploadOne = async (file: File) => {
    if (!me) return false;
    if (!file.type.startsWith("image/")) return toast.error("이미지 파일만 올릴 수 있어요."), false;
    if (file.size > 10 * 1024 * 1024) return toast.error("10MB보다 작은 이미지로 올려 주세요."), false;
    const ext = (file.type.split("/")[1] || file.name.split(".").pop() || "png").replace("jpeg", "jpg");
    const path = `${me.team.id}/${Date.now()}-${Math.random().toString(36).slice(2, 6)}.${ext}`;
    const { error } = await supabase.storage.from(BUCKET[kind]).upload(path, file, { upsert: false, contentType: file.type });
    if (error) return toast.error("올리지 못했어요. 다시 해 볼까요?"), false;
    const { error: e2 } = await supabase.from("charts").insert({ team_id: me.team.id, kind, storage_path: path, caption: "" });
    if (e2) return toast.error("올리지 못했어요. 다시 해 볼까요?"), false;
    return true;
  };

  const uploadMany = async (files: File[]) => {
    const imgs = files.filter((f) => f.type.startsWith("image/"));
    if (!imgs.length) return toast.error("이미지 파일만 올릴 수 있어요.");
    const room = max - countRef.current;
    if (room <= 0) return toast.error(`${max}장까지 올릴 수 있어요. 하나를 지우고 올려 주세요.`);
    if (imgs.length > room) toast(`${max}장까지라 ${room}장만 올려요.`);
    setBusy(true);
    let ok = 0;
    for (const f of imgs.slice(0, room)) if (await uploadOne(f)) ok++;
    setBusy(false);
    await reload();
    if (ok) toast.success(`이미지 ${ok}장을 올렸어요.`);
  };

  // Win+Shift+S 캡처 후 Ctrl+V
  const pasteRef = useRef(uploadMany);
  pasteRef.current = uploadMany;
  useEffect(() => {
    if (!pasteable || !allowUpload) return;
    const onPaste = (e: ClipboardEvent) => {
      const files = [...(e.clipboardData?.files ?? [])].filter((f) => f.type.startsWith("image/"));
      if (!files.length) return;
      e.preventDefault();
      pasteRef.current(files);
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, [pasteable, allowUpload]);

  // 버튼으로 붙여 넣기: 복사해 둔 이미지를 클립보드에서 읽는다 (안 되는 브라우저는 Ctrl+V 안내)
  const pasteFromClipboard = async () => {
    try {
      const items = await navigator.clipboard.read();
      const files: File[] = [];
      for (const it of items) {
        const type = it.types.find((t) => t.startsWith("image/"));
        if (type) files.push(new File([await it.getType(type)], `paste.${type.split("/")[1] || "png"}`, { type }));
      }
      if (!files.length) return toast.error("복사한 이미지가 없어요. 그래프 이미지를 먼저 복사해 주세요.");
      await uploadMany(files);
    } catch {
      toast("이 브라우저에서는 버튼으로 못 읽어요. 키보드 Ctrl + V를 눌러 주세요.");
    }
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
          <div className="flex flex-wrap gap-2">
            {pasteable && (
              <Button size="sm" disabled={busy || rows.length >= max} onClick={pasteFromClipboard}>
                <ClipboardPaste /> 복사한 이미지 붙여넣기
              </Button>
            )}
            <Button size="sm" variant="outline" disabled={busy || rows.length >= max} onClick={() => input.current?.click()}>
              <ImagePlus /> {busy ? "올리는 중..." : "이미지 올리기"}
            </Button>
          </div>
        )}
        <input
          ref={input}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            if (e.target.files?.length) uploadMany([...e.target.files]);
            e.target.value = "";
          }}
        />
      </div>
      {pasteable && allowUpload && rows.length < max && (
        <div
          className={cn(
            "rounded-md border-2 border-dashed p-4 text-center text-sm text-muted-foreground transition-colors",
            drag && "border-primary bg-primary/5 text-foreground",
          )}
          onDragOver={(e) => (e.preventDefault(), setDrag(true))}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            uploadMany([...e.dataTransfer.files]);
          }}
        >
          {busy ? (
            "올리는 중..."
          ) : (
            <>
              <span className="inline-flex flex-wrap items-center justify-center gap-1.5 text-base">
                <kbd className="rounded-md border bg-white px-2 py-0.5 font-bold text-foreground shadow-sm">Win + Shift + S</kbd> 캡처
                <span aria-hidden>→</span>
                <kbd className="rounded-md border bg-white px-2 py-0.5 font-bold text-foreground shadow-sm">Ctrl + V</kbd> 붙여 넣기
              </span>
              <br />
              파일을 끌어다 놓아도 돼요
            </>
          )}
        </div>
      )}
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
