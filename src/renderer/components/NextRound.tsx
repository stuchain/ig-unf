import { accountsInList, accountsToPickAgain, isUndecided, LISTS, type ListId } from "../../shared/lists";
import { useStore } from "../state/useStore";
import { Button } from "./ui";

/** What there is to choose in the list you were last in: people still undecided, or people to pick from again. */
export function useNextRound(list?: ListId) {
  const { accounts, lastImport, lastList } = useStore();
  const { id, title } = LISTS.find((l) => l.id === (list ?? lastList) && l.id !== "unavailable") ?? LISTS[0];
  const all = Object.values(accounts);
  return {
    id, title,
    left: accountsInList(id, all, lastImport).filter((a) => isUndecided(a)).length,
    again: accountsToPickAgain(id, all, lastImport).length
  };
}

/** Goes on with the list, or starts it over once everyone in it is decided. */
export function NextRoundButton({ round, short = false, ...props }: { round: ReturnType<typeof useNextRound>; short?: boolean; look?: "primary" | "secondary"; className?: string }) {
  const { busy, openQueue, pickAgain } = useStore();
  const { id, title, left, again } = round;
  if (left) return <Button {...props} onClick={() => openQueue(id)}>Continue: {title}, {left.toLocaleString()} left</Button>;
  if (again) return <Button {...props} disabled={busy} title="Go through the people you kept or muted once more" onClick={() => void pickAgain(id)}>Pick again{short ? "" : `: ${title}`}</Button>;
  return null;
}
