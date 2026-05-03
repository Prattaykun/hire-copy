import AppLayout from "@/components/AppLayout";
import PwaManager from "@/components/pwa/PwaManager";

export default function UsersLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AppLayout>
        <PwaManager />
        {children}
    </AppLayout>
  );
}
