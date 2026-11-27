import Link from "next/link";
import { Logo } from "@/components/Logo";

export default function NotFound() {
  return (
    <div className="grid min-h-[70vh] place-items-center px-6 py-16">
      <div className="text-center">
        <Logo size="lg" className="justify-center" />
        <p className="font-display mt-8 text-7xl font-bold text-shine">404</p>
        <h1 className="mt-3 text-xl font-bold text-white">هذي الصفحة ما هي موجودة</h1>
        <p className="mt-2 text-sm text-white/35">يبدو إن العجلة ودّتك لطريق مسدود.</p>
        <Link href="/" className="btn btn-gold mt-7">
          العودة إلى اللعبة
        </Link>
      </div>
    </div>
  );
}
