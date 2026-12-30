// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "DarkmatterMobile",
    platforms: [
        .iOS(.v17)
    ],
    products: [
        .library(name: "CCsgMobile", type: .static, targets: ["CCsgMobile"]),
        .library(name: "CsgMobileApp", targets: ["CsgMobileApp"])
    ],
    targets: [
        .target(
            name: "CCsgMobile",
            path: "Sources/CCsgMobile",
            sources: [
                "../../../../ide/csg_arena.c",
                "../../../../ide/csg_ide.c",
                "../../../../ui/csg_theme.c",
                "../../../../render/csg_render.c",
                "../../../../snow/csg_snow.c",
                "../../../../sync/csg_sync.c",
                "../../../../firejail/csg_firejail.c",
                "../../../csg_mesh.c",
                "../../../csg_qr.c",
                "../../../csg_mobile.c"
            ],
            publicHeadersPath: "include",
            cSettings: [
                .headerSearchPath("../../../.."),
                .define("NDEBUG", .when(configuration: .release)),
                .unsafeFlags([
                    "-std=c11", "-Wall", "-Wextra", "-Werror", "-Wpedantic",
                    "-O3", "-ffunction-sections", "-fdata-sections", "-fvisibility=hidden", "-fomit-frame-pointer"
                ], .when(configuration: .release)),
                .unsafeFlags([
                    "-std=c11", "-Wall", "-Wextra", "-Werror", "-Wpedantic"
                ], .when(configuration: .debug))
            ]
        ),
        .target(
            name: "CsgMobileApp",
            dependencies: ["CCsgMobile"],
            path: "Sources/CsgMobileApp"
        )
    ]
)
