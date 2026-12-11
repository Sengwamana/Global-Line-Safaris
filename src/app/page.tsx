import { HeroSection } from "@/domains/home/components/HeroSection";
import { ServicesPreviewSection } from "@/domains/home/components/ServicesPreview";
import { DestinationsSection } from "@/domains/home/components/DestinationsSection";
import { PackagesSection } from "@/domains/home/components/PackagesSection";
import { AboutPreviewSection } from "@/domains/home/components/AboutPreview";
import { WhyChoosePreview } from "@/domains/home/components/WhyChoosePreview";
import { GallerySection } from "@/domains/home/components/GallerySection";
import { CTASection } from "@/domains/home/components/CTASection";
import { JournalSection } from "@/domains/home/components/JournalSection";
import { PartnersSection } from "@/domains/home/components/PartnersSection";
import { siteConfig } from "@/lib/site";
import type { Metadata } from "next";
import { buildPageMetadata, getServiceCategories, getHomepageContent, getDestinations, getTourPackages, getGalleryImages, getSiteImages } from "@/lib/content/service.server";
import { JsonLd } from "@/components/shared/JsonLd";
export const revalidate = 60;
export async function generateMetadata(): Promise<Metadata> {
  return buildPageMetadata("home", {
    title: `${siteConfig.name} | Rwanda Safaris & East Africa Tours`,
    description: siteConfig.description,
    path: "/",
  });
}
export default async function HomePage() {
  const [categories, homepage, destinations, packages, galleryImages, images] = await Promise.all([
    getServiceCategories(), getHomepageContent(), getDestinations(), getTourPackages(), getGalleryImages(), getSiteImages()
  ]);

  const base = siteConfig.siteUrl.replace(/\/$/, "");
  const organization = {
    "@context": "https://schema.org",
    "@type": "TravelAgency",
    name: siteConfig.name,
    url: base,
    logo: `${base}/gls/logo.png`,
    image: `${base}/images/rwanda-hills.jpg`,
    description: siteConfig.description,
    email: siteConfig.email,
    telephone: siteConfig.phone,
    address: {
      "@type": "PostalAddress",
      streetAddress: "KG 7 Ave",
      addressLocality: "Kigali",
      addressCountry: "RW",
    },
    areaServed: ["Rwanda", "East Africa"],
    sameAs: siteConfig.socialLinks
      .map((link) => link.href)
      .filter((href) => typeof href === "string" && href.startsWith("http")),
  };

  const website = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: siteConfig.name,
    url: base,
    inLanguage: "en",
    potentialAction: {
      "@type": "SearchAction",
      target: `${base}/blog?q={search_term_string}`,
      "query-input": "required name=search_term_string",
    },
  };

  return <div>
    <JsonLd data={organization} />
    <JsonLd data={website} />
    <HeroSection {...homepage.hero} images={images.heroSlides} />
    <PartnersSection section={homepage.partners} />
    <AboutPreviewSection section={homepage.about} image={images.about} />
    <DestinationsSection destinations={destinations} section={homepage.destinations} />
    <ServicesPreviewSection categories={categories} section={homepage.services} />
    <PackagesSection packages={packages} section={homepage.packages} />
    <WhyChoosePreview pillars={homepage.whyChoose.items} section={homepage.whyChoose} />
    <GallerySection images={galleryImages} section={homepage.gallery} />
    <JournalSection />
    <CTASection section={homepage.finalCta} />
  </div>;
}
