import { expect, test } from "@playwright/test";
import { buttonVariants } from "../../src/components/ui/button";
import { cn } from "../../src/lib/utils";

for (const theme of ["light","dark"] as const) {
  test("filled button contrast in "+theme,async({page})=>{
    await page.emulateMedia({colorScheme:theme});
    await page.goto("/login");
    await expect(page.locator("html")).toHaveAttribute("data-theme",theme);
    for (const variant of ["default","destructive","warning","navy"] as const)
      for (const size of ["default","sm","lg","icon"] as const) {
        const ratios=await page.evaluate(className=>{
          function luminance(color:string) {
            const rgb=color.match(/\d+/g)!.slice(0,3).map(n=>Number(n)/255)
              .map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4);
            return rgb[0]*0.2126+rgb[1]*0.7152+rgb[2]*0.0722;
          }
          return [true,false].map(disabled=>{
            const el=document.createElement("button");
            el.disabled=disabled;
            el.className=className;
            document.body.append(el);
            const style=getComputedStyle(el);
            const a=luminance(style.color), b=luminance(style.backgroundColor);
            el.remove();
            return (Math.max(a,b)+0.05)/(Math.min(a,b)+0.05);
          });
        },cn(buttonVariants({variant,size})));
        expect(Math.min(...ratios),variant+" "+size).toBeGreaterThanOrEqual(4.5);
      }
  });
}
