// Parent app: phone first, one narrow column. Each page draws its own top bar.
export default function ParentLayout({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto flex min-h-screen w-full max-w-[560px] flex-col">{children}</div>;
}
