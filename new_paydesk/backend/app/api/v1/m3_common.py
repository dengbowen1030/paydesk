"""OpenAPI metadata for image responses served only after live authorization."""

BINARY_IMAGE_RESPONSES = {
    200: {
        "description": "按该资源的实时访问规则鉴权后返回图片二进制。",
        "content": {
            content_type: {"schema": {"type": "string", "format": "binary"}}
            for content_type in ("image/png", "image/jpeg", "image/webp")
        },
        "headers": {
            "Cache-Control": {"schema": {"type": "string", "const": "private, no-store"},
                              "description": "禁止浏览器与代理缓存受保护图片。"},
            "X-Content-Type-Options": {"schema": {"type": "string", "const": "nosniff"},
                                       "description": "禁止将图片响应解释为其他内容。"},
        },
    },
}
