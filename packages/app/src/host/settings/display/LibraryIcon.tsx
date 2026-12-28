const paths={
  gallery:"M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  share:"M8 11l8-5M8 13l8 5M8 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0M22 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0M22 19a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  folder:"M3 9V6a2 2 0 0 1 2-2h5l3 3h6a2 2 0 0 1 2 2v1M3 9h17a1.5 1.5 0 0 1 1.5 1.8l-1.3 7.5A2 2 0 0 1 18 20H5a2 2 0 0 1-2-2Z",
  down:"M6 9l6 6 6-6", import:"M12 3v12m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4",
  export:"M12 15V3m-5 5 5-5 5 5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4",
  rename:"m4 16 13-13 4 4L8 20l-5 1zM14 6l4 4",copy:"M9 8h11v13H9zM15 5V3H4v13h2",
};
export function LibraryIcon({name}:{name:keyof typeof paths}){
  return <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.75"><path d={paths[name]}/></svg>;
}
export function LookSwatch({tone}:{tone?:string}){
  return <span className="lookSample" aria-hidden="true" style={{color:tone}}>
    <svg width="26" height="26" viewBox="0 0 26 26" fill="currentColor" aria-hidden="true">
      <rect x="3" y="3" width="20" height="20" rx="5" opacity=".22"/>
      <rect x="3" y="3" width="6" height="20" rx="3" opacity=".8"/>
      <rect x="11" y="6" width="9" height="6" rx="2"/>
      <rect x="11" y="15" width="7" height="2" rx="1" opacity=".75"/>
    </svg>
  </span>;
}
