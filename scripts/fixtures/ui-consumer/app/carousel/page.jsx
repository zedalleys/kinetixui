import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious } from "@kinetixui/ui";

export default function Page() {
  return (
    <Carousel aria-label="Screens" className="mx-16 w-64">
      <CarouselContent>
        {[1, 2, 3].map((n) => (
          <CarouselItem key={n}>Slide {n}</CarouselItem>
        ))}
      </CarouselContent>
      <CarouselPrevious />
      <CarouselNext />
    </Carousel>
  );
}
