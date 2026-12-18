import { BottomSheet } from '../src/components/BottomSheet';
import { SearchResults } from '../src/components/Records';
export default function Search() {
  return (
    <BottomSheet title="Search" expanded>
      <SearchResults />
    </BottomSheet>
  );
}
