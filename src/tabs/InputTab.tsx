import { TxForm } from '../components/TxForm';
import { Upcoming } from '../components/Upcoming';

export function InputTab() {
  return (
    <div className="page">
      <header className="topbar glass tint"><h1>入力</h1></header>
      <div className="content">
        <Upcoming />
        <TxForm />
      </div>
    </div>
  );
}
