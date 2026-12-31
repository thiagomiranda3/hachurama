// Freestanding benchmark. Process one contiguous band excluding the outer rows.
// The input is an 8-bit darkness plane widened to i32. All shifts fit in i32.
extern "C" __attribute__((export_name("energy"))) void energy(
  const int* input, int* output, unsigned width, unsigned length
) {
 for(unsigned i=width;i<length-width;i++){
  const int dx=input[i+1]-input[i-1];
  const int dy=input[i+width]-input[i-width];
  output[i]=dx*dx+dy*dy;
 }
}
