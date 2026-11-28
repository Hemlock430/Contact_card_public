import Link from "next/link";

export const metadata = {
  title: "Page Not Found",
};

export default function NotFoundPage() {
  return (
    <main
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#0d0c0c",
        color: "#f2efec",
        fontFamily: "Poppins, system-ui, -apple-system, sans-serif",
        padding: "24px 16px",
      }}
    >
      <div
        style={{
          maxWidth: 420,
          width: "100%",
          background: "#161514",
          border: "1px solid #2a2826",
          borderRadius: 18,
          padding: "40px 28px",
          textAlign: "center",
        }}
      >
        <div
          style={{
            width: 48,
            height: 48,
            borderRadius: 12,
            background: "#c08ab4",
            color: "#fff",
            display: "grid",
            placeItems: "center",
            fontSize: 22,
            fontWeight: 600,
            margin: "0 auto 18px",
          }}
        >
          V
        </div>
        <h1 style={{ margin: "0 0 10px", fontSize: 20, fontWeight: 500 }}>Page not found</h1>
        <p style={{ margin: "0 0 18px", fontSize: 14, lineHeight: 1.6, color: "#948c85" }}>
          The page you are looking for does not exist or has been removed.
        </p>
        <Link href="/" style={{ color: "#c08ab4", fontSize: 14 }}>
          Go back home
        </Link>
      </div>
    </main>
  );
}
