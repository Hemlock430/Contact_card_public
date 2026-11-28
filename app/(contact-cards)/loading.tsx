export default function Loading() {
  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#0d0c0c",
      }}
      aria-label="Loading contact card"
    >
      <div
        style={{
          width: 32,
          height: 32,
          border: "2px solid #c08ab4",
          borderTopColor: "transparent",
          borderRadius: "50%",
          animation: "cc-spin 0.8s linear infinite",
        }}
      />
      <style>{`@keyframes cc-spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
