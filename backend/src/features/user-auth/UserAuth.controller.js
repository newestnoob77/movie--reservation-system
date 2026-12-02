import { userAuthService } from "./UserAuth.services.js";

export const userAuthController = {
  async register(req, res) {
    const result = await userAuthService.register(req.body);
    res.status(201).json({
      success: true,
      data: result,
    });
  },

  async login(req, res) {
    const result = await userAuthService.login(req.body);
    res.status(200).json({
      success: true,
      data: result,
    });
  },
};

export default userAuthController;
