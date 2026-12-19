import {
  managerCollection,
  type ManagerProfileUpdateInput,
} from "./profile.model.js";

export const getManagerProfile = async (email: string) => {
  return managerCollection.findOne(
    { email },
    {
      projection: {
        _id: 0,
        name: 1,
        email: 1,
        phone: 1,
        image: 1,
        address: 1,
      },
    }
  );
};

export const updateManagerProfile = async (
  email: string,
  data: ManagerProfileUpdateInput
) => {
  const result = await managerCollection.updateOne(
    { email },
    {
      $set: {
        ...data,
        updatedAt: new Date(),
      },
    }
  );

  if (!result.matchedCount) {
    throw new Error("Manager not found");
  }

  return getManagerProfile(email);
};
