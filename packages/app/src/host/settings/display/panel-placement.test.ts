import {it,expect} from "vitest";
import {placePanel} from "./panel-placement";
it("preserves the dragged position and avoids newly selected targets on either side",()=>{
  const anchor={x:690,y:35};
  const right={x:800,y:90,w:180,h:80},left={...right,x:30};
  expect(placePanel(anchor,300,600,[left],1000,700)).toEqual(anchor);
  expect(placePanel(anchor,300,600,[right],1000,700).x).toBe(8);
  expect(placePanel({x:10,y:15},300,600,[left],1000,700).x).toBe(692);
  expect(placePanel(anchor,300,600,[],1000,700)).toEqual(anchor);
});
it("moves vertically when a narrow screen has no free side",()=>{
  expect(placePanel({x:8,y:8},344,300,[{x:12,y:50,w:300,h:40}],360,720).y).toBe(412);
});
