import Foundation
import Vision
import CoreImage
import AppKit

// usage: lift <in.jpg> <out-mask.png>   writes a white-on-black subject mask at the input's size
let args = CommandLine.arguments
guard args.count == 3, let img = NSImage(contentsOfFile: args[1]),
      let cg = img.cgImage(forProposedRect: nil, context: nil, hints: nil) else { print("bad input"); exit(2) }
let req = VNGenerateForegroundInstanceMaskRequest()
let handler = VNImageRequestHandler(cgImage: cg, options: [:])
do {
  try handler.perform([req])
  guard let obs = req.results?.first else { print("no subject found"); exit(3) }
  let buf = try obs.generateScaledMaskForImage(forInstances: obs.allInstances, from: handler)
  let ci = CIImage(cvPixelBuffer: buf)
  let ctx = CIContext()
  let cs = CGColorSpaceCreateDeviceGray()
  guard let out = ctx.createCGImage(ci, from: ci.extent, format: .L8, colorSpace: cs) else { print("render failed"); exit(4) }
  let rep = NSBitmapImageRep(cgImage: out)
  try rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: args[2]))
  print("instances:", obs.allInstances.count, "size:", cg.width, "x", cg.height)
} catch { print("error:", error); exit(1) }
