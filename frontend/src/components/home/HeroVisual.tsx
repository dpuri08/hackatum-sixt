export function HeroVisual() {
  return (
    <div className="orbit-visual">
      <img
        src="/hero-car.webp"
        width={1100}
        height={941}
        fetchPriority="high"
        alt="Dark premium estate car in a studio with an orange orbit light"
        className="orbit-car absolute top-0 right-0 h-full w-full object-cover"
      />
    </div>
  )
}
