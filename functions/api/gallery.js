export async function onRequestGet() {
    const OWNER = "MedLife-Foundation";
    const REPOSITORY = "medlife-website";
    const BRANCH = "main";
    const IMAGE_FOLDER = "images";
    const GITHUB_URL = `https://api.github.com/repos/${OWNER}/${REPOSITORY}/git/trees/${BRANCH}?recursive=1`;

    const categorize = (name = "") => {
        const n = name.toLowerCase();
        if (/training|course|lecture|workshop|education|تدريب|دورة|كورس|محاضرة|تعليم/.test(n)) return "training";
        if (/health|medical|screen|screening|doctor|clinic|medicine|طب|صحة|طبي|عيادة|فحص|سكر|ضغط/.test(n)) return "health";
        if (/ramadan|eid|child|children|hospital|gift|food|aid|human|رمضان|عيد|طفل|أطفال|مشفى|هدايا|سلة|إنساني/.test(n)) return "humanitarian";
        return "community";
    };

    const fallbackPaths = [
        "images/image.png",
        "images/photo_104@25-11-2024_18-50-27_thumb.jpg",
        "images/photo_10@16-11-2024_01-51-40_thumb.jpg",
        "images/photo_12@10-11-2024_02-15-37.jpg",
        "images/photo_134@05-12-2024_15-35-35_thumb.jpg",
        "images/photo_135@05-12-2024_15-36-07.jpg"
    ];
    const imageForPath = path => {
        const name = path.split("/").pop();
        return {
            name,
            path,
            category: categorize(name),
            url: "/" + path.split("/").map(encodeURIComponent).join("/"),
            ...(path === "images/image.png" ? {thumbnail_url: "/images/medlife-gallery-cover.webp"} : {})
        };
    };

    let images;
    let maxAge = 300;
    try {
        const response = await fetch(GITHUB_URL, {
            headers: {
                "Accept": "application/vnd.github+json",
                "User-Agent": "MedLife-Website",
                "X-GitHub-Api-Version": "2022-11-28"
            },
            signal: AbortSignal.timeout(4000)
        });
        if (!response.ok) throw new Error(`GitHub API returned ${response.status}`);
        const data = await response.json();
        if (!Array.isArray(data.tree)) throw new Error("Invalid GitHub tree response.");

        const allowed = /\.(jpe?g|png|webp|gif|avif)$/i;
        images = data.tree.filter(item => {
            if (item?.type !== "blob" || typeof item.path !== "string") return false;
            const [folder, name, nested] = item.path.split("/");
            return folder === IMAGE_FOLDER && Boolean(name) && !nested &&
                (name === "image.png" || (name.startsWith("photo_") && allowed.test(name)));
        }).map(item => imageForPath(item.path));

        if (!images.length) throw new Error("No gallery photos found.");
        images.sort((a, b) => a.path.localeCompare(b.path, undefined, { numeric: true, sensitivity: "base" }));
    } catch (error) {
        console.error("MedLife Gallery Error:", error);
        images = fallbackPaths.map(imageForPath);
        maxAge = 60;
    }

    return Response.json({ success: true, count: images.length, images }, {
        headers: { "Cache-Control": `public, max-age=${maxAge}` }
    });
}
