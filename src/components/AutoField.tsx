import { useField } from "@/hooks/useEntries";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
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

/** 칸 단위 자동 저장 입력칸. "○○이 쓰는 중"과 저장 상태를 보여 준다. */
export function AutoField({ field, label, hint, placeholder, required, multiline = true, rows = 3, className }: Props) {
  const f = useField(field);
  const id = `f-${field}`;
  return (
    <div className={cn("space-y-1.5", className)}>
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={id}>
          {label}
          {required && <span className="ml-1 text-destructive">*</span>}
        </Label>
        <span className="text-xs text-muted-foreground" aria-live="polite">
          {f.others.length > 0 && <span className="mr-2 font-semibold text-accent">{f.others.join(", ")} 쓰는 중</span>}
          {f.status === "saving" && "저장 중..."}
          {f.status === "saved" && "저장했어요"}
          {f.status === "error" && <span className="text-destructive">저장 못 했어요. 다시 써 볼까요?</span>}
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
          className={cn(f.others.length > 0 && "border-accent")}
        />
      ) : (
        <Input
          id={id}
          value={f.value}
          placeholder={placeholder}
          onChange={(e) => f.onChange(e.target.value)}
          onFocus={f.onFocus}
          onBlur={f.onBlur}
          className={cn(f.others.length > 0 && "border-accent")}
        />
      )}
    </div>
  );
}
