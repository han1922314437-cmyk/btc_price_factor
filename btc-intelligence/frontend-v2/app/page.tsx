import Live from "./Live";
import Dashboard from "./Dashboard";
export default function Page() {
  return (
    <>
      <Live />
      <Dashboard detail={false} />
    </>
  );
}
