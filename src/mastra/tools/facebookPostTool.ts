import { createTool } from "@mastra/core/tools";
import { z } from "zod";

export const postToFacebookTool = createTool({
  id: "post-to-facebook",
  description: "Posts a message to a Facebook Page using the Graph API",
  inputSchema: z.object({
    message: z.string().describe("The message content to post on Facebook"),
  }),
  outputSchema: z.object({
    success: z.boolean(),
    postId: z.string().optional(),
    error: z.string().optional(),
  }),
  execute: async ({ context, mastra }) => {
    const logger = mastra?.getLogger();
    const { message } = context;

    logger?.info("📘 [FacebookPostTool] Starting Facebook post");
    logger?.info("📝 [FacebookPostTool] Message length:", { length: message.length });

    const pageId = process.env.FACEBOOK_PAGE_ID;
    const pageAccessToken = process.env.FACEBOOK_PAGE_ACCESS_TOKEN;

    if (!pageId || !pageAccessToken) {
      logger?.error("❌ [FacebookPostTool] Missing Facebook credentials");
      return {
        success: false,
        error: "Missing Facebook Page ID or Page Access Token",
      };
    }

    try {
      // Debug: Check what permissions this page token actually has
      const debugResponse = await fetch(
        `https://graph.facebook.com/v19.0/me/permissions?access_token=${pageAccessToken}`
      );
      const permissionsData = await debugResponse.json();
      logger?.info("🔍 [FacebookPostTool] Page token permissions:", {
        permissions: permissionsData.data,
      });

      logger?.info("🌐 [FacebookPostTool] Posting to Facebook Page", { pageId });

      const response = await fetch(
        `https://graph.facebook.com/v19.0/${pageId}/feed`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            message: message,
            access_token: pageAccessToken,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        logger?.error("❌ [FacebookPostTool] Facebook API error", {
          status: response.status,
          error: data,
        });
        return {
          success: false,
          error: data.error?.message || "Failed to post to Facebook",
        };
      }

      logger?.info("✅ [FacebookPostTool] Successfully posted to Facebook", {
        postId: data.id,
      });

      return {
        success: true,
        postId: data.id,
      };
    } catch (error) {
      logger?.error("❌ [FacebookPostTool] Exception occurred", { error });
      return {
        success: false,
        error: error instanceof Error ? error.message : "Unknown error occurred",
      };
    }
  },
});
