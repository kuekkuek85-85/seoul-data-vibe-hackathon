import { Fragment } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { TRAINING_BASE } from "@/lib/route";
import { Toaster } from "sonner";
import { EventProvider } from "@/hooks/useEvent";
import { MeProvider } from "@/hooks/useMe";
import StudentPage from "@/pages/Student";
import AdminPage from "@/pages/admin/AdminPage";
import JudgePage from "@/pages/Judge";
import ScreenPage from "@/pages/Screen";
import NotFound from "@/pages/NotFound";

/**
 * 라우트
 *  /          학생 (학교+학번+이름으로 입장)
 *  /admin     교사 대시보드 (운영진 PIN 하나를 같이 씀). 심사 점수 입력도 여기서 할 수 있음
 *  /judge     심사 (?code=, 지도교사에게만 링크 공유, 심사위원 이름 선택)
 *  /screen    관람(프로젝터)
 *  /training, /training/admin, /training/judge, /training/screen  교사 연수 행사 (같은 화면, 다른 행사. lib/route.ts)
 * 멘토는 플랫폼에 들어오지 않고 돌아다니며 피드백한다. 학생이 받은 피드백을 직접 기록한다.
 */
export default function App() {
  return (
    <EventProvider>
      <BrowserRouter>
        <Routes>
          {["", TRAINING_BASE].map((b) => (
            <Fragment key={b || "main"}>
              <Route
                path={b || "/"}
                element={
                  <MeProvider>
                    <StudentPage />
                  </MeProvider>
                }
              />
              <Route path={`${b}/admin`} element={<AdminPage />} />
              <Route path={`${b}/judge`} element={<JudgePage />} />
              <Route path={`${b}/screen`} element={<ScreenPage />} />
            </Fragment>
          ))}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
      <Toaster position="top-center" richColors />
    </EventProvider>
  );
}
