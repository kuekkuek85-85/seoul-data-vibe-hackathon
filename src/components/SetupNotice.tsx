import { useEvent } from "@/hooks/useEvent";

/** 행사 정보를 못 불러왔을 때(환경 변수 없음, 연결 실패) 보여 주는 안내 */
export function SetupNotice() {
  const { error, loading } = useEvent();
  return (
    <div className="flex min-h-screen items-center justify-center p-6 text-lg text-muted-foreground">
      {loading ? "불러오는 중이에요..." : (error ?? "행사 정보를 찾지 못했어요.")}
    </div>
  );
}
