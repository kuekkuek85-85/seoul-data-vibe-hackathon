import { Link } from "react-router-dom";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4">
      <div className="text-2xl font-bold">없는 화면이에요</div>
      <Link to="/" className="text-primary underline">
        처음으로 가기
      </Link>
    </div>
  );
}
