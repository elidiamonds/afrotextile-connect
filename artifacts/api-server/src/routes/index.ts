import { Router, type IRouter } from "express";
import healthRouter from "./health";
import trendsRouter from "./trends";
import productsRouter from "./products";
import vendorsRouter from "./vendors";
import ordersRouter from "./orders";
import storageRouter from "./storage";
import shopifyRouter from "./shopify";
import shopifyVendorCatalogRouter from "./shopifyVendorCatalog";
import vendorFollowsRouter from "./vendorFollows";
import vendorMessagingRouter from "./vendorMessaging";
import newsletterRouter from "./newsletter";
import trendDeskRouter from "./trendDesk";

const router: IRouter = Router();

router.use(healthRouter);
router.use(trendsRouter);
router.use(productsRouter);
router.use(vendorsRouter);
router.use(ordersRouter);
router.use(storageRouter);
router.use(shopifyRouter);
router.use(shopifyVendorCatalogRouter);
router.use(vendorFollowsRouter);
router.use(vendorMessagingRouter);
router.use(newsletterRouter);
router.use(trendDeskRouter);

export default router;
