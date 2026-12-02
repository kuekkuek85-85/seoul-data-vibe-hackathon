import { BrowserRouter, Route, Routes } from "react-router-dom";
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
 * 멘토는 플랫폼에 들어오지 않고 돌아다니며 피드백한다. 학생이 받은 피드백을 직접 기록한다.
 */
export default function App() {
  return (
    <EventProvider>
      <BrowserRouter>
        <Routes>
          <Route
            path="/"
            element={
              <MeProvider>
                <StudentPage />
              </MeProvider>
            }
          />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="/judge" element={<JudgePage />} />
          <Route path="/screen" element={<ScreenPage />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
      <Toaster position="top-center" richColors />
    </EventProvider>
  );
}
