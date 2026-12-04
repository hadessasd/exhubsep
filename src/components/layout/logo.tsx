import { Link } from "@tanstack/react-router";
import { GraduationCap } from "lucide-react";

export function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2" aria-label="ExamHub home">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-accent text-white shadow-sm">
        <GraduationCap className="h-5 w-5" />
      </span>
      <span className="font-display text-lg font-extrabold tracking-tight text-fg">
        Exam<span className="text-primary">Hub</span>
      </span>
    </Link>
  );
}
