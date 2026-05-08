// Utility to build correct image URLs
export function getImageUrl(svgPath) {
    if (!svgPath) return null;
    const normalized = svgPath.replace(/\\/g, "/");
    const path = normalized.startsWith("/") ? normalized : `/${normalized}`;
    return `${window.location.origin}${path}`;
}
