import { BottomSheet } from '../src/components/BottomSheet';
import { AppInput } from '../src/components/kit';

export default function Search() {
  return (
    <BottomSheet title="Search">
      <AppInput label="Find a record" placeholder="Category or note" />
    </BottomSheet>
  );
}
