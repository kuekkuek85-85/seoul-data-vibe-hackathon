import { SetupNotice } from "@/components/SetupNotice";
import { useEffect, useState } from "react";
import { LogOut, Monitor } from "lucide-react";
import { RubricButton } from "@/components/RubricGuide";
import { StaffLogin } from "@/components/StaffLogin";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAdminData } from "@/hooks/useAdminData";
import { useEvent } from "@/hooks/useEvent";
import { useStaff } from "@/hooks/useStaff";
import { stageName } from "@/lib/stages";
import { supabase } from "@/lib/supabase";
import { Attendance } from "./Attendance";
import { Banner } from "./Banner";
import { Board, HelpQueue } from "./Board";
import { Exports } from "./Exports";
import { JudgingAwards } from "./JudgingAwards";
import { Office } from "./Office";
import { PresentControl, TemplateEditor } from "./PresentControl";
import { Roster } from "./Roster";
import { SettingsPanel, StageControl, SurveyPanel } from "./StageControl";
import { TeamDetail } from "./TeamDetail";
import { teamLabel } from "@/lib/utils";
import { path } from "@/lib/route";

export default function AdminPage() {
  const staff = useStaff("admin");
  const { event } = useEvent();
  if (!event) return <SetupNotice />;
  if (!staff.ready) return null;
  if (!staff.ok) return <StaffLogin role="admin" onLogin={(id, s) => staff.login(id, s)} />;
  return <Dashboard onLogout={staff.logout} />;
}

function Dashboard({ onLogout }: { onLogout: () => void }) {
  const { event, schools } = useEvent();
  const data = useAdminData();
  const [tab, setTab] = useState("board");
  const [teamId, setTeamId] = useState<string | null>(null);
  useEffect(() => {
    // 참가자 테이블은 Realtime 대상이 아니라(개인정보) 30초마다 다시 읽는다
    const id = setInterval(() => data.participants.reload(), 30_000);
    return () => clearInterval(id);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const openHelp = data.help.rows.filter((h) => h.status === "open" || h.status === "assigned").length;
  const openTeam = (id: string) => {
    setTeamId(id);
    setTab("team");
  };

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 flex flex-wrap items-center justify-between gap-4 border-b bg-card px-5 py-3">
        <div>
          <div className="text-xs text-muted-foreground">운영진 대시보드</div>
          <div className="font-bold">{event?.name}</div>
        </div>
        <div className="flex items-center gap-4">
          <div className="text-right">
            <div className="text-xs text-muted-foreground">지금 단계</div>
            <div className="font-bold">{stageName(event?.current_stage)}</div>
          </div>
          {!event?.ai_enabled && <span className="rounded bg-destructive px-2 py-1 text-xs font-bold text-destructive-foreground">AI 꺼짐</span>}
          <RubricButton variant="outline" size="sm" className="border-amber-400 text-amber-800 hover:bg-amber-50" />
          <Button variant="outline" size="sm" asChild>
            <a href={path("/screen")} target="_blank" rel="noreferrer">
              <Monitor /> 관람 화면
            </a>
          </Button>
          <Button variant="ghost" size="icon" onClick={onLogout} aria-label="로그아웃">
            <LogOut />
          </Button>
        </div>
      </header>
      <main className="p-5">
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="mb-2">
            <TabsTrigger value="attendance">출석부</TabsTrigger>
            <TabsTrigger value="banner">플래카드</TabsTrigger>
            <TabsTrigger value="board">현황판</TabsTrigger>
            <TabsTrigger value="office">이룸 오피스</TabsTrigger>
            <TabsTrigger value="stage">단계 제어</TabsTrigger>
            <TabsTrigger value="help">도움 요청{openHelp ? ` (${openHelp})` : ""}</TabsTrigger>
            <TabsTrigger value="team">팀 상세</TabsTrigger>
            <TabsTrigger value="roster">명단·팀</TabsTrigger>
            <TabsTrigger value="survey">설문</TabsTrigger>
            <TabsTrigger value="present">발표</TabsTrigger>
            <TabsTrigger value="template">템플릿</TabsTrigger>
            <TabsTrigger value="judging">심사·시상</TabsTrigger>
            <TabsTrigger value="settings">설정</TabsTrigger>
            <TabsTrigger value="export">내보내기</TabsTrigger>
          </TabsList>
          <TabsContent value="attendance">
            <Attendance data={data} schools={schools} />
          </TabsContent>
          <TabsContent value="banner">
            <Banner />
          </TabsContent>
          <TabsContent value="board">
            <Board data={data} schools={schools} onOpenTeam={openTeam} />
          </TabsContent>
          <TabsContent value="office">
            <Office data={data} onOpenTeam={openTeam} />
          </TabsContent>
          <TabsContent value="stage">
            <StageControl />
          </TabsContent>
          <TabsContent value="help">
            <HelpQueue data={data} />
          </TabsContent>
          <TabsContent value="team">
            <div className="mb-4">
              <select className="h-10 rounded-md border bg-background px-3" value={teamId ?? ""} onChange={(e) => setTeamId(e.target.value)}>
                <option value="">팀 고르기</option>
                {data.teams.rows.map((t) => (
                  <option key={t.id} value={t.id}>
                    {teamLabel(t)}
                  </option>
                ))}
              </select>
            </div>
            {teamId && <TeamDetail teamId={teamId} mode="admin" />}
          </TabsContent>
          <TabsContent value="roster">
            <Roster data={data} schools={schools} />
          </TabsContent>
          <TabsContent value="survey">
            <SurveyPanel participants={data.participants.rows} />
          </TabsContent>
          <TabsContent value="present">
            <PresentControl teams={data.teams.rows} members={data.byTeam} />
          </TabsContent>
          <TabsContent value="template">
            <TemplateEditor />
          </TabsContent>
          <TabsContent value="judging">
            <JudgingAwards data={data} schools={schools} />
          </TabsContent>
          <TabsContent value="settings">
            <SettingsPanel teams={data.teams.rows} />
          </TabsContent>
          <TabsContent value="export">
            <Exports data={data} schools={schools} />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
