'use strict';
const {
  Model
} = require('sequelize');
module.exports = (sequelize, DataTypes) => {
  class LoginLog extends Model {
    /**
     * Helper method for defining associations.
     * This method is not a part of Sequelize lifecycle.
     * The `models/index` file will call this method automatically.
     */
    static associate(models) {
      LoginLog.belongsTo(models.User, { as: 'account', foreignKey: 'userId', constraints: false });
    }
  }
  LoginLog.init({
    userId: DataTypes.INTEGER,
    ip: DataTypes.STRING,
    userAgent: DataTypes.STRING,
    success: DataTypes.BOOLEAN
  }, {
    sequelize,
    modelName: 'LoginLog',
    updatedAt: false
  });
  return LoginLog;
};
