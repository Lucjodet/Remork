// swift cutout.swift photo.jpg mask.png ...: where the person is, found by macOS itself.
import AppKit
import CoreImage
import Vision

let args = Array(CommandLine.arguments.dropFirst())
for i in stride(from: 0, to: args.count - 1, by: 2) {
  guard let photo = CIImage(contentsOf: URL(fileURLWithPath: args[i])) else { fatalError("cannot read \(args[i])") }
  let find = VNGeneratePersonSegmentationRequest()
  find.qualityLevel = .accurate
  find.outputPixelFormat = kCVPixelFormatType_OneComponent8
  try VNImageRequestHandler(ciImage: photo).perform([find])
  guard let found = find.results?.first else { fatalError("nobody in \(args[i])") }
  let mask = CIImage(cvPixelBuffer: found.pixelBuffer)
  let full = mask.transformed(by: .init(scaleX: photo.extent.width / mask.extent.width, y: photo.extent.height / mask.extent.height))
  try CIContext().writePNGRepresentation(of: full, to: URL(fileURLWithPath: args[i + 1]), format: .L8, colorSpace: CGColorSpaceCreateDeviceGray())
}
