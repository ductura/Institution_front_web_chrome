import {expect, it} from "vitest";
import {PAGES, barFor, shellRole} from "../../routes";
import {identify} from "../settings/display/ScreenLooks";

// Exercise the complete private staff catalogue, including pages shared with faculty administrators.
// Each sample contains a tenant, query, hash and fictional path parameter that must not enter the key.
for(const account of ["institution_admin","operator","network_engineer","app_admin"] as const){
  const role=shellRole(account);
  const pages=PAGES.filter(page=>!page.public && (page.accounts?.includes(account) ??
    (!page.roles.length || (role!==null && page.roles.includes(role)))));
  it(account+" uses registered appearance keys on all "+pages.length+" eligible routes",()=>{
    expect(pages.length).toBeGreaterThan(0);
    for(const page of pages){
      const path=page.path.replace(/\[[^\]]+\]/g,"example-record");
      const space=barFor(path,role,[account])??role??"operator";
      const route="/aplikacija/fakultet/private-college"+path+"?q=private-query#private-fragment";
      expect(identify(route,space).key).toBe(space+":"+page.path);
    }
  });
}
