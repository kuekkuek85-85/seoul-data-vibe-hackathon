import { AutoField } from "@/components/AutoField";
import { WriteFirst } from "@/components/WriteFirst";
import { STAGE_MAP } from "@/lib/stages";
import { Section, StageHeader } from "./ui";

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
        <p className="mt-2 rounded-md bg-secondary/60 p-3 text-sm">먼저 팀이 직접 써요. 다 쓰고 점검하면 AI가 질문을 해 줘요.</p>
      </StageHeader>
      <Section title="서울에서 불편했던 점">
        <AutoField field="inconvenience" label="우리가 겪었거나 본 불편한 점" required rows={4} />
      </Section>
      <Section title="문제 후보와 데이터 질문" desc="후보는 1개만 써도 되고, 3개까지 쓸 수 있어요.">
        <Candidate n={1} required />
        <Candidate n={2} />
        <Candidate n={3} />
      </Section>
      <Section title="최종 선택">
        <AutoField field="final_choice" label="고른 문제 1개" required multiline={false} />
        <AutoField field="final_reason" label="고른 이유" required rows={3} />
      </Section>
      <WriteFirst def={STAGE_MAP.idea} />
    </div>
  );
}
