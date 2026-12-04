"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";

// Loaded on demand so standalone apps never download or embed the site's navbar and footer.
const Navbar = dynamic(() => import("./Navbar").then((m) => m.Navbar));
const Footer = dynamic(() => import("./Footer").then((m) => m.Footer));

/** Standalone apps that live in this deployment but must not show the site's navbar or footer. */
const STANDALONE = ["/trader"];

function useStandalone(): boolean {
  const path = usePathname() ?? "";
  return STANDALONE.some((p) => path === p || path.startsWith(`${p}/`));
}

export function SiteHeader() {
  return useStandalone() ? null : <Navbar />;
}

export function SiteFooter() {
  return useStandalone() ? null : <Footer />;
}
