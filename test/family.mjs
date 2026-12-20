// Motion and localization fixtures use the original five known profiles.
export function fixedFamily() {
  const key = 'nekomu.household.v3';
  if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({
    order:Array.from({length:100},(_,i)=>i), count:5, owned:5, cats:[], bonds:[],
  }));
}
