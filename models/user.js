'use strict';
const {
  Model
} = require('sequelize');
module.exports = (sequelize, DataTypes) => {
  class User extends Model {
    /**
     * Helper method for defining associations.
     * This method is not a part of Sequelize lifecycle.
     * The `models/index` file will call this method automatically.
     */
    static associate(models) {
      // define association here
    }
  }
  User.init({
    email: {
      type: DataTypes.STRING,
      allowNull: false,
      unique: true
    },
    emailVerifiedAt: DataTypes.DATE,
    emailTwoFactor: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    sessionVersion: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    emailChallenges: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
    username: { type: DataTypes.STRING(24), allowNull: false, unique: true },
    status: { type: DataTypes.STRING(120), allowNull: false, defaultValue: '' },
    avatar: DataTypes.JSONB,
    pinnedTweetId: DataTypes.INTEGER,
    allowMessagesFromAll: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    passwordHash: {
      type: DataTypes.STRING,
      allowNull: false
    },
    role: {
      type: DataTypes.STRING,
      defaultValue: 'user'
    },
    failedLoginAttempts: {
      type: DataTypes.INTEGER,
      defaultValue: 0
    },
    lockUntil: {
      type: DataTypes.DATE,
      allowNull: true
    },
    isBanned: {
      type: DataTypes.BOOLEAN,
      defaultValue: false
    },
    banReason: {
      type: DataTypes.STRING,
      allowNull: true
    }
  }, {
    sequelize,
    modelName: 'User',
  });
  return User;
};