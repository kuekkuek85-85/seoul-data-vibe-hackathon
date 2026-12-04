import { isOfficeFile, officeViewerUrl } from "@/lib/lecture";
import { cn } from "@/lib/utils";

/** 수업 자료 한 장. 이미지는 그대로, PPT/PPTX는 Office 온라인 뷰어로 (장 넘기기는 뷰어 안에서). */
export function LectureSlide({ src, alt, className }: { src: string; alt?: string; className?: string }) {
  if (isOfficeFile(src)) {
    return (
      <div className="space-y-1">
        <iframe src={officeViewerUrl(src)} title={alt ?? "수업 자료"} className={cn("aspect-[16/10] w-full rounded-lg border bg-white", className)} allowFullScreen />
        <div className="text-right text-xs text-muted-foreground">
          PPT는 화면 안에서 직접 넘겨요.{" "}
          <a href={src} className="underline" download>
            파일 받기
          </a>
        </div>
      </div>
    );
  }
  return <img src={src} alt={alt ?? ""} className={cn("w-full rounded-lg border bg-white object-contain", className)} />;
}
