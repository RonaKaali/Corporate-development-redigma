import Image from "next/image";

export function BrandLogo({ className }: { className?: string }) {
  return (
    <div className={`flex justify-center ${className || ""}`}>
      <Image
        src="/brand/logo-primary.png"
        width={924}
        height={282}
        alt="Re.digma"
        priority
        className="h-10 w-auto"
      />
    </div>
  );
}
