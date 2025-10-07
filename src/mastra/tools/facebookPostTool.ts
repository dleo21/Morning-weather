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
    const userAccessToken = process.env.FACEBOOK_USER_ACCESS_TOKEN;

    if (!pageId || !userAccessToken) {
      logger?.error("❌ [FacebookPostTool] Missing Facebook credentials");
      return {
        success: false,
        error: "Missing Facebook Page ID or User Access Token",
      };
    }

    try {
      // Step 1: Get Page Access Token from User Access Token
      logger?.info("🔑 [FacebookPostTool] Converting user token to page token");
      
      const tokenResponse = await fetch(
        `https://graph.facebook.com/v19.0/${pageId}?fields=access_token&access_token=${userAccessToken}`
      );

      const tokenData = await tokenResponse.json();

      if (!tokenResponse.ok || !tokenData.access_token) {
        logger?.error("❌ [FacebookPostTool] Failed to get page access token", {
          status: tokenResponse.status,
          error: tokenData,
        });
        return {
          success: false,
          error: tokenData.error?.message || "Failed to retrieve page access token",
        };
      }

      const pageAccessToken = tokenData.access_token;
      logger?.info("✅ [FacebookPostTool] Successfully obtained page access token");

      // Debug: Check token permissions
      const debugResponse = await fetch(
        `https://graph.facebook.com/v19.0/debug_token?input_token=${pageAccessToken}&access_token=${userAccessToken}`
      );
      const debugData = await debugResponse.json();
      logger?.info("🔍 [FacebookPostTool] Page token debug info:", {
        scopes: debugData.data?.scopes,
        isValid: debugData.data?.is_valid,
        userId: debugData.data?.user_id,
      });

      // Step 2: Post to Facebook Page using Page Access Token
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
