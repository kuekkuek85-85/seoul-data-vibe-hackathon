import { AutoField } from "@/components/AutoField";
import { WriteFirst } from "@/components/WriteFirst";
import { STAGE_MAP } from "@/lib/stages";
import { Bot, CheckSquare, PenLine } from "lucide-react";
import { Flow, Section, StageHeader } from "./ui";

function Candidate({ n, required }: { n: number; required?: boolean }) {
  return (
    <div className="space-y-3 rounded-md border p-4">
      <div className="font-bold">문제 후보 {n}</div>
      <AutoField field={`cand${n}_problem`} label="해결하고 싶은 문제" required={required} rows={2} />
      <div className="grid gap-3 md:grid-cols-3">
        <AutoField field={`cand${n}_question`} label="알고 싶은 질문" required={required} rows={3} placeholder="예) 어느 자치구에 공공 자전거 대여소가 부족할까?" />
        <AutoField field={`cand${n}_items`} label="필요한 데이터 항목" required={required} rows={3} placeholder="예) 자치구별 대여소 수, 인구" />
        <AutoField field={`cand${n}_where`} label="어디에 있을 것 같나요?" rows={3} placeholder="예) 서울 열린데이터광장" />
      </div>
    </div>
  );
}

export function Idea() {
  return (
    <div className="space-y-6">
      <StageHeader stage="idea">
        <Flow steps={[{ icon: PenLine, title: "팀이 직접 쓰기" }, { icon: CheckSquare, title: "자기 점검" }, { icon: Bot, title: "AI 질문 받고 고치기" }]} />
      </StageHeader>
      <Section title="서울에서 불편했던 점">
        <AutoField field="inconvenience" label="우리가 겪었거나 본 불편한 점" required rows={4} />
      </Section>
      <Section title="문제 후보와 데이터 질문" desc="1개만 써도 OK · 3개까지">
        <Candidate n={1} required />
        {[2, 3].map((n) => (
          <details key={n} className="group rounded-md border">
            <summary className="cursor-pointer select-none p-4 font-bold text-dm-700">+ 문제 후보 {n} 쓰기 (선택)</summary>
            <div className="px-1 pb-1">
              <Candidate n={n} />
            </div>
          </details>
        ))}
      </Section>
      <Section title="최종 선택">
        <AutoField field="final_choice" label="고른 문제 1개" required multiline={false} />
        <AutoField field="final_reason" label="고른 이유" required rows={3} />
      </Section>
      <WriteFirst def={STAGE_MAP.idea} />
    </div>
  );
}
